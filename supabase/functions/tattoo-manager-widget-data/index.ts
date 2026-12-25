import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const enc = new TextEncoder();
const b64urlDecode = (value: string) => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
};
async function hmac(keyBytes: Uint8Array, value: string) {
  const rawKey = new Uint8Array(keyBytes.length);
  rawKey.set(keyBytes);
  const key = await crypto.subtle.importKey("raw", rawKey.buffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value)));
}
function safeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function verifyToken(token: string, botToken: string) {
  if (token.length > 4096) throw new Error("INVALID_TOKEN");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("INVALID_TOKEN");
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
  if (header?.alg !== "HS256" || header?.typ !== "JWT") throw new Error("INVALID_TOKEN");
  const signingKey = await hmac(enc.encode("TM_WIDGET_SESSION_V1"), botToken);
  const expected = await hmac(signingKey, parts[0] + "." + parts[1]);
  if (!safeEqual(expected, b64urlDecode(parts[2]))) throw new Error("INVALID_TOKEN_SIGNATURE");
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  const now = Math.floor(Date.now() / 1000);
  if (claims?.iss !== "tattoo-manager-widget" || claims?.aud !== "tattoo-manager-android" ||
      claims?.scope !== "widget:read" || !claims?.sub || !claims?.studio_id ||
      !Number.isSafeInteger(claims?.exp) || claims.exp <= now || claims.exp > now + 7 * 24 * 60 * 60 + 60) {
    throw new Error("TOKEN_EXPIRED_OR_INVALID");
  }
  return { userId: String(claims.sub), studioId: String(claims.studio_id) };
}
async function rows(base: string, key: string, table: string, query: string) {
  const response = await fetch(base + "/rest/v1/" + table + "?" + query, {
    headers: { apikey: key, Authorization: "Bearer " + key },
  });
  if (!response.ok) throw new Error("READ_FAILED_" + table + "_" + response.status);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("INVALID_TABLE_RESPONSE");
  return data;
}
const sum = (items: any[]) => items.reduce((total, item) => total + (Number(item.amount) || 0), 0);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    const authorization = req.headers.get("authorization") || "";
    const match = authorization.match(/^Bearer ([A-Za-z0-9._-]{20,4096})$/);
    if (!match) return json({ error: "UNAUTHORIZED" }, 401);
    const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const base = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!botToken || !base || !key) return json({ error: "WIDGET_DATA_NOT_CONFIGURED" }, 503);
    const identity = await verifyToken(match[1], botToken);
    if (!/^[0-9a-f-]{36}$/i.test(identity.studioId)) return json({ error: "INVALID_STUDIO" }, 401);
    const input = await req.json().catch(() => ({}));
    const requestedZone = typeof input?.timezone === "string" ? input.timezone.slice(0, 80) : "UTC";
    let timeZone = "UTC";
    try { new Intl.DateTimeFormat("en-US", { timeZone: requestedZone }); timeZone = requestedZone; } catch { /* use UTC for invalid client zone */ }

    // Re-check ownership on every request so a stale widget token cannot outlive a studio reassignment.
    const owner = await rows(base, key, "tm_studios",
      "id=eq." + encodeURIComponent(identity.studioId) +
      "&owner_telegram_user_id=eq." + encodeURIComponent(identity.userId) + "&select=id&limit=1");
    if (owner.length !== 1) return json({ error: "MASTER_ACCESS_REVOKED" }, 403);

    const now = new Date();
    const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(now).reduce((acc: Record<string, string>, part) => { if (part.type !== "literal") acc[part.type] = part.value; return acc; }, {});
    const today = dateParts.year + "-" + dateParts.month + "-" + dateParts.day;
    const monthStart = today.slice(0, 7) + "-01";
    const [year, month, day] = today.split("-").map(Number);
    const nextDate = new Date(Date.UTC(year, month - 1, day + 7));
    const nextWeek = nextDate.toISOString().slice(0, 10);
    const studio = "studio_id=eq." + encodeURIComponent(identity.studioId);
    const [appointments, incomeToday, incomeMonth] = await Promise.all([
      rows(base, key, "tm_appointments", studio +
        "&requested_date=gte." + today + "&requested_date=lte." + nextWeek +
        "&status=not.in.(cancelled,declined)&select=id,client_name,requested_date,requested_time,status,project_type&order=requested_date.asc,requested_time.asc&limit=40"),
      rows(base, key, "tm_finance_transactions", studio +
        "&transaction_type=eq.income&transaction_date=eq." + today + "&select=amount&limit=1000"),
      rows(base, key, "tm_finance_transactions", studio +
        "&transaction_type=eq.income&transaction_date=gte." + monthStart +
        "&transaction_date=lte." + today + "&select=amount&limit=5000"),
    ]);
    const todays = appointments.filter((item: any) => String(item.requested_date || "").slice(0, 10) === today);
    const upcoming = appointments.slice(0, 3).map((item: any) => ({
      time: String(item.requested_time || "").slice(0, 5),
      date: String(item.requested_date || "").slice(0, 10),
      client: String(item.client_name || "Клиент").slice(0, 60),
      status: String(item.status || ""),
      project: String(item.project_type || "").slice(0, 60),
    }));
    return json({
      ok: true,
      generated_at: now.toISOString(),
      date: today,
      today_appointments: todays.length,
      pending_appointments: todays.filter((item: any) => ["pending", "reschedule_pending"].includes(String(item.status))).length,
      upcoming,
      today_revenue: sum(incomeToday),
      month_revenue: sum(incomeMonth),
      messages: { unread: null, available: false },
      ai_team: { status: "open_in_app" },
    });
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error);
    const status = message.includes("TOKEN") || message.includes("INVALID") ? 401 :
      message.includes("READ_FAILED") ? 503 : 500;
    return json({ error: status === 401 ? "UNAUTHORIZED" : status === 503 ? "DATA_SOURCE_UNAVAILABLE" : "WIDGET_REFRESH_FAILED" }, status);
  }
});
