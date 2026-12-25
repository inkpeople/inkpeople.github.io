import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const projectUrl = "https://ndetzxmpkfqcbzftaxtv.supabase.co";
const redirect = (provider: string) => projectUrl + "/functions/v1/tattoo-manager-social-oauth/callback/" + provider;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const html = (title: string, message: string, ok = true) => new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="margin:0;background:#101010;color:#f5f5f5;font:16px system-ui;display:grid;min-height:100vh;place-items:center"><main style="max-width:420px;padding:28px;text-align:center"><div style="font-size:28px">${ok ? "✓" : "!"}</div><h2>${title}</h2><p style="color:#aaa;line-height:1.5">${message}</p><p style="color:#777;font-size:12px">Можно закрыть это окно и вернуться в TATTOO MANAGER.</p></main></body></html>`.replace(/[^\x00-\x7F]/g, ch => `&#${ch.codePointAt(0)};`), { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } });

let sqlClient: ReturnType<typeof postgres> | null = null;
function db() {
  if (!sqlClient) {
    const url = Deno.env.get("DATABASE_URL");
    if (!url) throw new Error("DATABASE_URL_MISSING");
    sqlClient = postgres(url, { ssl: "require", max: 2, idle_timeout: 10, connect_timeout: 10 });
  }
  return sqlClient;
}
async function telegramUser(initData: string) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN_NOT_CONFIGURED");
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) throw new Error("INVALID_TELEGRAM_INIT_DATA");
  p.delete("hash");
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => k + "=" + v).join("\n");
  const enc = new TextEncoder();
  const k0 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", k0, enc.encode(token));
  const k1 = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", k1, enc.encode(check)));
  const actual = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  if (actual !== hash) throw new Error("INVALID_TELEGRAM_SIGNATURE");
  const authDate = Number(p.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > 600 || authDate > Date.now() / 1000 + 30) throw new Error("TELEGRAM_INIT_DATA_EXPIRED");
  const user = p.get("user");
  if (!user) throw new Error("TELEGRAM_USER_MISSING");
  return JSON.parse(user) as { id: number };
}
function randomHex(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function sha256(value: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function encryptionKey() {
  const raw = Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_NOT_CONFIGURED");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_MUST_BE_32_BYTES_BASE64");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt"]);
}
async function encrypt(value: string) {
  const key = await encryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  const packed = new Uint8Array(iv.length + data.byteLength);
  packed.set(iv); packed.set(new Uint8Array(data), iv.length);
  let binary = ""; for (const b of packed) binary += String.fromCharCode(b);
  return btoa(binary);
}
function credentials(provider: string) {
  if (provider === "vk") return { id: Deno.env.get("VK_CLIENT_ID"), secret: Deno.env.get("VK_CLIENT_SECRET") };
  if (provider === "instagram") return { id: Deno.env.get("INSTAGRAM_APP_ID") || Deno.env.get("META_APP_ID"), secret: Deno.env.get("INSTAGRAM_APP_SECRET") || Deno.env.get("META_APP_SECRET") };
  if (provider === "threads") return { id: Deno.env.get("THREADS_APP_ID") || Deno.env.get("META_APP_ID"), secret: Deno.env.get("THREADS_APP_SECRET") || Deno.env.get("META_APP_SECRET") };
  return { id: Deno.env.get("META_APP_ID"), secret: Deno.env.get("META_APP_SECRET") };
}
function missingSecrets(provider: string) {
  const c = credentials(provider);
  const missing = [];
  if (!c.id) missing.push(provider === "vk" ? "VK_CLIENT_ID" : provider === "instagram" ? "INSTAGRAM_APP_ID или META_APP_ID" : provider === "threads" ? "THREADS_APP_ID или META_APP_ID" : "META_APP_ID");
  if (!c.secret) missing.push(provider === "vk" ? "VK_CLIENT_SECRET" : provider === "instagram" ? "INSTAGRAM_APP_SECRET или META_APP_SECRET" : provider === "threads" ? "THREADS_APP_SECRET или META_APP_SECRET" : "META_APP_SECRET");
  if (!Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY")) missing.push("SOCIAL_TOKEN_ENCRYPTION_KEY");
  return missing;
}
async function start(provider: string, studioId: string) {
  const missing = missingSecrets(provider);
  if (missing.length) throw new Error("SOCIAL_SECRETS_MISSING:" + missing.join(", "));
  if (provider === "whatsapp_business") {
    if (!Deno.env.get("WHATSAPP_CONFIG_ID")) throw new Error("WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID_MISSING");
    throw new Error("WHATSAPP_USES_EMBEDDED_SIGNUP: этот канал подключается через отдельное окно Meta Embedded Signup, а не обычный OAuth redirect.");
  }
  const c = credentials(provider);
  const state = randomHex(32);
  const verifier = provider === "vk" ? randomHex(48) : null;
  const challenge = verifier ? btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "") : null;
  await db()`insert into private.tm_social_oauth_states(state_hash, studio_id, provider, created_at, expires_at, consumed_at, code_verifier)
    values (${await sha256(state)}, ${studioId}::uuid, ${provider}, now(), now() + interval '10 minutes', null, ${verifier})`;
  const cb = redirect(provider);
  let url: URL;
  if (provider === "vk") {
    url = new URL("https://id.vk.com/authorize");
    url.search = new URLSearchParams({ client_id: c.id!, redirect_uri: cb, response_type: "code", state, code_challenge: challenge!, code_challenge_method: "S256" }).toString();
  } else if (provider === "instagram") {
    url = new URL("https://www.instagram.com/oauth/authorize");
    url.search = new URLSearchParams({ client_id: c.id!, redirect_uri: cb, response_type: "code", scope: "instagram_business_basic,instagram_business_content_publish", state, enable_fb_login: "0", force_authentication: "1" }).toString();
  } else {
    url = new URL("https://threads.net/oauth/authorize");
    url.search = new URLSearchParams({ client_id: c.id!, redirect_uri: cb, response_type: "code", scope: "threads_basic,threads_content_publish", state }).toString();
  }
  return url.toString();
}
async function exchange(provider: string, code: string, verifier: string | null, deviceId: string | null) {
  const c = credentials(provider);
  const cb = redirect(provider);
  let response: Response;
  if (provider === "vk") {
    response = await fetch("https://id.vk.com/oauth2/auth", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.id!, client_secret: c.secret!, redirect_uri: cb, code_verifier: verifier || "", ...(deviceId ? { device_id: deviceId } : {}) }) });
  } else if (provider === "instagram") {
    response = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: c.id!, client_secret: c.secret!, grant_type: "authorization_code", redirect_uri: cb, code }) });
  } else {
    response = await fetch("https://graph.threads.net/oauth/access_token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: c.id!, client_secret: c.secret!, grant_type: "authorization_code", redirect_uri: cb, code }) });
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) throw new Error("PROVIDER_TOKEN_EXCHANGE_FAILED:" + JSON.stringify(body).slice(0, 500));
  let token = String(body.access_token);
  let expires = body.expires_in ? new Date(Date.now() + Number(body.expires_in) * 1000) : null;
  if (provider === "instagram" && body.access_token) {
    const long = await fetch("https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=" + encodeURIComponent(c.secret!) + "&access_token=" + encodeURIComponent(token));
    const lj = await long.json().catch(() => ({}));
    if (long.ok && lj.access_token) { token = String(lj.access_token); expires = lj.expires_in ? new Date(Date.now() + Number(lj.expires_in) * 1000) : expires; }
  }
  if (provider === "threads") {
    const long = await fetch("https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=" + encodeURIComponent(c.secret!) + "&access_token=" + encodeURIComponent(token));
    const lj = await long.json().catch(() => ({}));
    if (long.ok && lj.access_token) { token = String(lj.access_token); expires = lj.expires_in ? new Date(Date.now() + Number(lj.expires_in) * 1000) : expires; }
  }
  let accountId = "", accountName = "";
  try {
    const endpoint = provider === "vk" ? "https://api.vk.com/method/users.get?v=5.199&access_token=" + encodeURIComponent(token) :
      provider === "instagram" ? "https://graph.instagram.com/me?fields=user_id,username&access_token=" + encodeURIComponent(token) :
      "https://graph.threads.net/v1.0/me?fields=id,username&access_token=" + encodeURIComponent(token);
    const pr = await fetch(endpoint); const pj = await pr.json();
    if (provider === "vk") { const u = pj.response?.[0]; accountId = String(u?.id || ""); accountName = [u?.first_name, u?.last_name].filter(Boolean).join(" "); }
    else { accountId = String(pj.id || pj.user_id || ""); accountName = String(pj.username || ""); }
  } catch { /* token exchange succeeded; metadata can be refreshed later */ }
  return { accessToken: token, refreshToken: body.refresh_token ? String(body.refresh_token) : null, expires, accountId, accountName, scopes: Array.isArray(body.scope) ? body.scope : typeof body.scope === "string" ? body.scope.split(/[ ,]+/).filter(Boolean) : [] };
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const path = url.pathname.split("/").filter(Boolean);
  try {
    const callbackIndex = path.indexOf("callback");
    if (req.method === "GET" && callbackIndex >= 0 && path[callbackIndex + 1]) {
      const provider = path[callbackIndex + 1];
      if (!["vk", "instagram", "threads", "whatsapp_business"].includes(provider)) return html("Неизвестная платформа", "Проверьте адрес возврата.", false);
      const error = url.searchParams.get("error_description") || url.searchParams.get("error");
      if (error) return html("Авторизация отменена", "Платформа не выдала доступ: " + error, false);
      const state = url.searchParams.get("state") || "";
      const code = url.searchParams.get("code") || "";
      if (!state || !code) return html("Не удалось подключить", "Платформа не вернула код авторизации или state.", false);
      const rows = await db()`update private.tm_social_oauth_states set consumed_at = now()
        where state_hash = ${await sha256(state)} and provider = ${provider} and consumed_at is null and expires_at > now()
        returning studio_id, code_verifier`;
      if (!rows.length) {
        const prior = await db()`select studio_id from private.tm_social_oauth_states where state_hash = ${await sha256(state)} and provider = ${provider} and consumed_at is not null and expires_at > now() limit 1`;
        if (prior.length) {
          const connected = await db()`select id from public.tm_social_connections where studio_id = ${prior[0].studio_id} and provider = ${provider} and status = 'connected' limit 1`;
          if (connected.length) return html("Аккаунт уже подключён", "Авторизация уже была успешно завершена. Вернитесь в TATTOO MANAGER.", true);
        }
        return html("Ссылка устарела", "Запустите подключение заново из кабинета мастера.", false);
      }
      if (provider === "whatsapp_business") return html("Требуется отдельная настройка", "WhatsApp Business подключается через Meta Embedded Signup. Обычный OAuth callback для него не используется.", false);
      const tok = await exchange(provider, code, rows[0].code_verifier, url.searchParams.get("device_id"));
      const accessCipher = await encrypt(tok.accessToken);
      const refreshCipher = tok.refreshToken ? await encrypt(tok.refreshToken) : null;
      const [connection] = await db()`insert into public.tm_social_connections(studio_id, provider, status, account_name, external_account_id, granted_scopes, connected_at, last_checked_at, last_error, created_at, updated_at)
        values (${rows[0].studio_id}, ${provider}, 'connected', ${tok.accountName || null}, ${tok.accountId || null}, ${tok.scopes}::text[], now(), now(), null, now(), now())
        on conflict (studio_id, provider) do update set status='connected', account_name=excluded.account_name, external_account_id=excluded.external_account_id, granted_scopes=excluded.granted_scopes, connected_at=now(), last_checked_at=now(), last_error=null, updated_at=now()
        returning id`;
      await db()`insert into private.tm_social_tokens(connection_id, access_token_ciphertext, refresh_token_ciphertext, encryption_version, token_expires_at, updated_at)
        values (${connection.id}, ${accessCipher}, ${refreshCipher}, 1, ${tok.expires?.toISOString() || null}, now())
        on conflict (connection_id) do update set access_token_ciphertext=excluded.access_token_ciphertext, refresh_token_ciphertext=excluded.refresh_token_ciphertext, encryption_version=1, token_expires_at=excluded.token_expires_at, updated_at=now()`;
      return html("Аккаунт подключён", "Авторизация завершена. Вернитесь в TATTOO MANAGER и обновите статусы.");
    }
    if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
    const user = await telegramUser(req.headers.get("x-telegram-init-data") || "");
    const body = await req.json();
    if (body.action === "start") {
      const provider = String(body.provider || "");
      if (!["vk", "instagram", "threads", "whatsapp_business"].includes(provider)) return json({ error: "INVALID_PROVIDER" }, 400);
      const owners = await db()`select id from public.tm_studios where owner_telegram_user_id = ${user.id} limit 1`;
      if (!owners.length) return json({ error: "MASTER_NOT_LINKED" }, 403);
      const authUrl = await start(provider, String(owners[0].id));
      return json({ ok: true, auth_url: authUrl });
    }
    if (body.action === "get_vk_communities" || body.action === "connect_vk_community") {
      const owners = await db()`select id from public.tm_studios where owner_telegram_user_id = ${user.id} limit 1`;
      if (!owners.length) return json({ error: "MASTER_NOT_LINKED" }, 403);
      const studioId = String(owners[0].id);
      const vk = await db()`select id from public.tm_social_connections where studio_id = ${studioId} and provider = 'vk' and status = 'connected' limit 1`;
      if (!vk.length) return json({ error: "VK_ACCOUNT_NOT_CONNECTED" }, 409);
      if (body.action === "get_vk_communities") {
        const rows = await db()`select id, community_id, community_name, screen_name, status, granted_scopes, last_checked_at, last_error from private.tm_social_vk_communities where studio_id = ${studioId} and status <> 'disconnected' order by created_at desc`;
        return json({ ok: true, communities: rows });
      }
      let communityId = String(body.community_id || "").trim();
      communityId = communityId.replace("https://vk.com/", "").replace("http://vk.com/", "").replace("https://m.vk.com/", "").replace("@", "").replace(/^club/i, "").replace(/^public/i, "").replace(/\/$/, "");
      const accessToken = String(body.community_access_token || "").trim();
      if (!/^\d{1,20}$/.test(communityId)) return json({ error: "VK_COMMUNITY_ID_INVALID" }, 400);
      if (accessToken.length < 30 || accessToken.length > 4096) return json({ error: "VK_COMMUNITY_TOKEN_INVALID" }, 400);
      const api = async (method: string, params: Record<string,string>) => {
        const query = new URLSearchParams({ ...params, access_token: accessToken, v: "5.199" });
        const response = await fetch("https://api.vk.com/method/" + method + "?" + query.toString());
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.error) throw new Error("VK_API_" + (payload.error?.error_code || response.status) + ":" + String(payload.error?.error_msg || "VK API request failed"));
        return payload.response;
      };
      let group: any;
      try {
        const groups = await api("groups.getById", { group_ids: communityId, fields: "name,screen_name" });
        group = Array.isArray(groups) ? groups[0] : groups?.groups?.[0] || groups?.[0];
        if (!group?.id) throw new Error("VK_COMMUNITY_NOT_FOUND");
      } catch (e) {
        const msg = String((e as Error).message || e);
        return json({ error: msg.includes("VK_API_") ? msg : "VK_COMMUNITY_TOKEN_CHECK_FAILED" }, 400);
      }
      try {
        await api("messages.getConversations", { group_id: String(group.id), count: "1" });
      } catch (e) {
        const msg = String((e as Error).message || e);
        return json({ error: msg.includes("VK_API_") ? msg : "VK_MESSAGES_PERMISSION_REQUIRED" }, 403);
      }
      const tokenCipher = await encrypt(accessToken);
      const scopes = ["messages"];
      const [saved] = await db()`insert into private.tm_social_vk_communities(studio_id, connection_id, community_id, community_name, screen_name, access_token_ciphertext, granted_scopes, status, last_checked_at, last_error, created_at, updated_at)
        values (${studioId}, ${vk[0].id}, ${String(group.id)}, ${String(group.name || "Сообщество VK")}, ${String(group.screen_name || "") || null}, ${tokenCipher}, ${scopes}::text[], 'connected', now(), null, now(), now())
        on conflict (studio_id, community_id) do update set connection_id=excluded.connection_id, community_name=excluded.community_name, screen_name=excluded.screen_name, access_token_ciphertext=excluded.access_token_ciphertext, granted_scopes=excluded.granted_scopes, status='connected', last_checked_at=now(), last_error=null, updated_at=now()
        returning id, community_id, community_name, screen_name, status, granted_scopes, last_checked_at`;
      return json({ ok: true, community: saved, note: "VK community token validated and encrypted." });
    }
    if (body.action === "disconnect") {
      const provider = String(body.provider || "");
      if (!["vk", "instagram", "threads", "whatsapp_business"].includes(provider)) return json({ error: "INVALID_PROVIDER" }, 400);
      const owners = await db()`select id from public.tm_studios where owner_telegram_user_id = ${user.id} limit 1`;
      if (!owners.length) return json({ error: "MASTER_NOT_LINKED" }, 403);
      await db()`delete from private.tm_social_tokens t using public.tm_social_connections c where t.connection_id=c.id and c.studio_id=${owners[0].id} and c.provider=${provider}`;
      await db()`update public.tm_social_connections set status='disconnected', updated_at=now(), last_error=null where studio_id=${owners[0].id} and provider=${provider}`;
      return json({ ok: true });
    }
    return json({ error: "UNKNOWN_ACTION" }, 400);
  } catch (e) {
    const message = String((e as Error)?.message || e);
    console.error("SOCIAL_OAUTH_ERROR", message);
    if (message.startsWith("SOCIAL_SECRETS_MISSING:")) return json({ error: "SOCIAL_SECRETS_MISSING", missing: message.split(":")[1].split(", ") }, 503);
    if (message === "WHATSAPP_USES_EMBEDDED_SIGNUP: этот канал подключается через отдельное окно Meta Embedded Signup, а не обычный OAuth redirect.") return json({ error: "WHATSAPP_EMBEDDED_SIGNUP_REQUIRED" }, 501);
    if (message.startsWith("WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID_MISSING")) return json({ error: "WHATSAPP_CONFIG_MISSING" }, 503);
    return json({ error: message.slice(0, 500) }, 400);
  }
});