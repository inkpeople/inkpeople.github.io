import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const cors = {
  "Access-Control-Allow-Origin": "https://t.me",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
let sql: ReturnType<typeof postgres> | null = null;
function db() {
  if (!sql) {
    const url = Deno.env.get("DATABASE_URL");
    if (!url) throw new Error("DATABASE_URL_MISSING");
    sql = postgres(url, { ssl: "require", max: 1, idle_timeout: 10, connect_timeout: 10 });
  }
  return sql;
}
async function authenticate(initData: string) {
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!botToken || !initData) throw new Error("TELEGRAM_AUTH_REQUIRED");
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) throw new Error("INVALID_TELEGRAM_INIT_DATA");
  p.delete("hash");
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k,v]) => k + "=" + v).join("\n");
  const enc = new TextEncoder();
  const k0 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", k0, enc.encode(botToken));
  const k1 = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", k1, enc.encode(check)));
  const actual = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  if (actual !== hash) throw new Error("INVALID_TELEGRAM_SIGNATURE");
  const authDate = Number(p.get("auth_date") || 0);
  if (!authDate || Date.now()/1000-authDate > 600 || authDate > Date.now()/1000+30) throw new Error("TELEGRAM_INIT_DATA_EXPIRED");
  const rawUser = p.get("user");
  if (!rawUser) throw new Error("TELEGRAM_USER_MISSING");
  const user = JSON.parse(rawUser);
  if (Number(user.id) !== 347239773) throw new Error("OWNER_ONLY");
  return user;
}
async function decrypt(ciphertext: string) {
  const raw = Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("TOKEN_DECRYPTION_NOT_CONFIGURED");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("TOKEN_KEY_INVALID");
  const key = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  const packed = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));
  if (packed.length < 29) throw new Error("TOKEN_CIPHERTEXT_INVALID");
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packed.slice(0,12) }, key, packed.slice(12));
  return new TextDecoder().decode(clear);
}
async function vkCall(method: string, values: Record<string,string>) {
  const response = await fetch("https://api.vk.com/method/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...values, v: "5.199" }).toString(),
  });
  const body = await response.json().catch(() => ({}));
  return { httpOk: response.ok, httpStatus: response.status, body };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    await authenticate(req.headers.get("x-telegram-init-data") || "");
    const rows = await db()`select s.id as studio_id, v.access_token_ciphertext, v.community_id
      from public.tm_studios s
      join private.tm_social_vk_communities v on v.studio_id=s.id
      where s.owner_telegram_user_id=347239773
        and v.community_id='165526060' and v.status='connected'
      order by v.created_at desc limit 1`;
    if (!rows.length) return json({ ok:false, stage:"database", error:"VK_COMMUNITY_NOT_CONNECTED" }, 404);
    const token = await decrypt(String(rows[0].access_token_ciphertext));
    const communityId = String(rows[0].community_id);

    // Read every page of community conversations. No message history is opened.
    const pageSize = 200;
    const maxConversations = 10000;
    let offset = 0;
    let total = 0;
    const peers = new Set<number>();
    let nonUserDialogs = 0;
    while (true) {
      const page = await vkCall("messages.getConversations", {
        access_token: token,
        group_id: communityId,
        count: String(pageSize),
        offset: String(offset),
        filter: "all",
      });
      if (!page.httpOk || page.body?.error || !page.body?.response) {
        return json({
          ok:false, stage:"getConversations", offset, http_status:page.httpStatus,
          vk_error_code:page.body?.error?.error_code ?? null,
          vk_error:page.body?.error?.error_msg ? "VK rejected conversation read request" : null,
          conversations_read:offset > 0, conversations_seen:offset,
        });
      }
      const response = page.body.response;
      total = Number(response.count ?? total);
      const items = Array.isArray(response.items) ? response.items : [];
      for (const item of items) {
        const peerId = Number(item?.conversation?.peer?.id ?? 0);
        // Direct user dialogs have positive peer IDs below the VK group-chat range.
        if (Number.isSafeInteger(peerId) && peerId > 0 && peerId < 2000000000) peers.add(peerId);
        else nonUserDialogs++;
      }
      offset += items.length;
      if (items.length === 0 || offset >= total) break;
      if (offset >= maxConversations) {
        return json({ ok:false, stage:"pagination", error:"CONVERSATION_LIMIT_REACHED",
          total_conversations:total, conversations_read:offset, limit:maxConversations });
      }
    }

    const userIds = [...peers];
    const results: Array<{ user_id:number; allowed:boolean|null; error_code:number|null }> = [];
    // VK's permission-check method accepts one user_id per call. Check in small batches.
    for (let i = 0; i < userIds.length; i += 3) {
      const batch = userIds.slice(i, i + 3);
      const checked = await Promise.all(batch.map(async (userId) => {
        const result = await vkCall("messages.isMessagesFromGroupAllowed", {
          access_token: token,
          group_id: communityId,
          user_id: String(userId),
        });
        if (!result.httpOk || result.body?.error || !result.body?.response) {
          return { user_id:userId, allowed:null, error_code:Number(result.body?.error?.error_code ?? 0) || null };
        }
        return { user_id:userId, allowed:Number(result.body.response.is_allowed) === 1, error_code:null };
      }));
      results.push(...checked);
      if (i + 3 < userIds.length) await new Promise(resolve => setTimeout(resolve, 350));
    }

    const allowed = results.filter(x => x.allowed === true).length;
    const denied = results.filter(x => x.allowed === false).length;
    const failed = results.filter(x => x.allowed === null).length;
    return json({
      ok: failed === 0,
      stage: "complete",
      community_id: communityId,
      total_conversations: total,
      conversations_read: offset,
      direct_user_dialogs: userIds.length,
      non_user_dialogs_skipped: nonUserDialogs,
      permission_allowed: allowed,
      permission_denied: denied,
      permission_check_failed: failed,
      results,
      messages_sent: 0,
      message_history_read: false,
      database_changed: false,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "UNKNOWN_ERROR";
    const status = message === "OWNER_ONLY" ? 403 : message.includes("TELEGRAM") || message.includes("OWNER") ? 401 : 500;
    return json({ ok:false, error:message }, status);
  }
});