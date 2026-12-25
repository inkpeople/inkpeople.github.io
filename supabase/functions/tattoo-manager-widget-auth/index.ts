import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://inkpeople.github.io",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const hex = (bytes: Uint8Array) => [...bytes].map(x => x.toString(16).padStart(2, "0")).join("");

async function hmac(keyBytes: Uint8Array, value: string) {
  const rawKey = new Uint8Array(keyBytes.length);
  rawKey.set(keyBytes);
  const key = await crypto.subtle.importKey("raw", rawKey.buffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value)));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifyTelegramInitData(initData: string, botToken: string) {
  if (!initData || initData.length > 16_384) throw new Error("INVALID_INIT_DATA");
  const params = new URLSearchParams(initData);
  const supplied = params.get("hash") || "";
  if (!/^[a-f0-9]{64}$/i.test(supplied)) throw new Error("INVALID_INIT_DATA_HASH");
  params.delete("hash");
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => k + "=" + v).join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken);
  const actual = hex(await hmac(secret, check));
  if (!safeEqual(actual, supplied.toLowerCase())) throw new Error("INVALID_TELEGRAM_SIGNATURE");
  const authDate = Number(params.get("auth_date") || 0);
  const now = Math.floor(Date.now() / 1000);
  if (!authDate || authDate > now + 60 || now - authDate > 86_400) throw new Error("TELEGRAM_INIT_DATA_EXPIRED");
  const rawUser = params.get("user");
  if (!rawUser || rawUser.length > 4096) throw new Error("TELEGRAM_USER_MISSING");
  const user = JSON.parse(rawUser);
  if (!Number.isSafeInteger(Number(user.id)) || Number(user.id) <= 0) throw new Error("INVALID_TELEGRAM_USER");
  return { id: String(user.id) };
}
async function issueWidgetToken(userId: string, studioId: string, botToken: string) {
  const header = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(enc.encode(JSON.stringify({
    iss: "tattoo-manager-widget",
    aud: "tattoo-manager-android",
    sub: userId,
    studio_id: studioId,
    scope: "widget:read",
    iat: now,
    exp: now + 7 * 24 * 60 * 60,
  })));
  const unsigned = header + "." + payload;
  const signingKey = await hmac(enc.encode("TM_WIDGET_SESSION_V1"), botToken);
  return unsigned + "." + b64url(await hmac(signingKey, unsigned));
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://inkpeople.github.io") return json({ error: "ORIGIN_NOT_ALLOWED" }, 403);
  try {
    const body = await req.json();
    const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!botToken || !supabaseUrl || !serviceKey) return json({ error: "WIDGET_AUTH_NOT_CONFIGURED" }, 503);
    const user = await verifyTelegramInitData(String(body?.init_data || ""), botToken);
    const url = supabaseUrl.replace(/\/$/, "") + "/rest/v1/tm_studios?owner_telegram_user_id=eq." +
      encodeURIComponent(user.id) + "&select=id,studio_name&limit=2";
    const response = await fetch(url, { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } });
    if (!response.ok) return json({ error: "MASTER_LOOKUP_FAILED" }, 502);
    const studios = await response.json();
    if (!Array.isArray(studios) || studios.length !== 1) return json({ error: studios?.length ? "MULTIPLE_MASTER_STUDIOS" : "MASTER_NOT_LINKED" }, 403);
    const token = await issueWidgetToken(user.id, String(studios[0].id), botToken);
    return json({ ok: true, token, expires_in: 604800, studio_name: String(studios[0].studio_name || "Tattoo Manager") });
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error);
    const known = ["INVALID_INIT_DATA", "INVALID_INIT_DATA_HASH", "INVALID_TELEGRAM_SIGNATURE", "TELEGRAM_INIT_DATA_EXPIRED", "TELEGRAM_USER_MISSING", "INVALID_TELEGRAM_USER"];
    return json({ error: known.includes(message) ? message : "WIDGET_AUTH_FAILED" }, known.includes(message) ? 401 : 500);
  }
});
