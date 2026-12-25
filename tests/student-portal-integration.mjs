import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const apiUrl = process.env.API_URL || "http://127.0.0.1:54321";
const anonKey = process.env.ANON_KEY;
const botToken = "integration-test-only-not-a-real-telegram-token";
const studioId = "10000000-0000-4000-8000-000000000001";
assert.ok(anonKey, "ANON_KEY must be supplied by the disposable local Supabase stack");

function signedInitData(userId, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams();
  params.set("auth_date", String(authDate));
  params.set("query_id", "AAEAAAE-test-query");
  params.set("user", JSON.stringify({ id: userId, first_name: "Synthetic" }));
  const check = [...params.entries()].sort(([a],[b]) => a.localeCompare(b))
    .map(([k,v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  params.set("hash", hash);
  return params.toString();
}
async function call(action, payload, initData) {
  const response = await fetch(`${apiUrl}/functions/v1/tattoo-student-portal`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
      "x-telegram-init-data": initData,
    },
    body: JSON.stringify({ action, ...payload }),
  });
  return { status: response.status, body: await response.json() };
}
function registration(phone, dob, userId, invite_code) {
  return call("register", {
    full_name: "Synthetic Learner",
    phone,
    date_of_birth: dob,
    studio_id: studioId,
    ...(invite_code ? { invite_code } : {}),
  }, signedInitData(userId));
}
function login(phone, dob, userId, invite_code) {
  return call("login", {
    phone,
    date_of_birth: dob,
    ...(invite_code ? { invite_code } : {}),
  }, signedInitData(userId));
}

// Invalid Telegram signature must be rejected before any database operation.
{
  const raw = new URLSearchParams(signedInitData(41001));
  raw.set("hash", "0".repeat(64));
  const result = await call("login", { phone: "5550001234", date_of_birth: "1990-01-02" }, raw.toString());
  assert.equal(result.status, 401);
  assert.equal(result.body.error, "INVALID_TELEGRAM_SIGNATURE");
}

// initData older than the 10-minute registration/login window must be rejected.
{
  const result = await call("login", { phone: "5550001234", date_of_birth: "1990-01-02" }, signedInitData(41002, Math.floor(Date.now()/1000)-601));
  assert.equal(result.status, 401);
  assert.equal(result.body.error, "TELEGRAM_INIT_DATA_EXPIRED");
}

// New self-registration binds the signed Telegram identity.
{
  const result = await registration("5550001111", "1992-03-04", 42001);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.ok, true);
  assert.equal(result.body.student.full_name, "Synthetic Learner");
  assert.ok(result.body.token);
}

// The same verified Telegram identity can log in; another identity cannot claim it by phone/DOB.
{
  const same = await login("5550001111", "1992-03-04", 42001);
  assert.equal(same.status, 200, JSON.stringify(same.body));
  assert.equal(same.body.telegram_linked, true);
  const other = await login("5550001111", "1992-03-04", 42002);
  assert.equal(other.status, 409);
  assert.equal(other.body.error, "STUDENT_TELEGRAM_ALREADY_LINKED");
}

// Master-created, unlinked student requires a one-time invitation code.
{
  const missing = await login("5550001234", "1990-01-02", 43001);
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error, "INVITE_CODE_REQUIRED");
  const linked = await login("5550001234", "1990-01-02", 43001, "ABCDEF1234");
  assert.equal(linked.status, 200, JSON.stringify(linked.body));
  assert.equal(linked.body.telegram_linked, true);
  assert.ok(linked.body.token);
  const reuse = await login("5550001234", "1990-01-02", 43002, "ABCDEF1234");
  assert.equal(reuse.status, 409);
  assert.equal(reuse.body.error, "STUDENT_TELEGRAM_ALREADY_LINKED");
}

// Ambiguous phone matches are rejected rather than selecting an arbitrary student.
{
  const result = await registration("5550009999", "1991-02-03", 44001);
  assert.equal(result.status, 409);
  assert.equal(result.body.error, "PHONE_MATCH_AMBIGUOUS");
}

// Rate limiting is durable in Postgres and blocks the sixth attempt in a 10-minute window.
{
  const attempts = [];
  for (let i = 0; i < 6; i++) {
    attempts.push(await login("5550007777", "1994-05-06", 45001));
  }
  for (let i = 0; i < 5; i++) assert.notEqual(attempts[i].body.error, "AUTH_RATE_LIMITED");
  assert.equal(attempts[5].status, 429);
  assert.equal(attempts[5].body.error, "AUTH_RATE_LIMITED");
}

console.log("Supabase Edge Function integration tests passed: Telegram signature, expiry, self-registration, identity binding, invite code, duplicate phone, and database rate limit.");
