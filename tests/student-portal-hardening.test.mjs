import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync("supabase/functions/tattoo-student-portal/index.ts", "utf8");
const student = readFileSync("tattoo-manager-v2/student.html", "utf8");
const master = readFileSync("tattoo-manager-v2/index.html", "utf8");
const sql = readFileSync("supabase/drafts/student-auth-rate-limit.sql", "utf8");

test("register and login require fresh Telegram initData", () => {
  assert.match(api, /action\|\|""\)===?["']register["']/);
  assert.match(api, /action\|\|""\)===?["']login["']/);
  assert.ok((api.match(/telegramUser\(rawInitData,600\)/g) || []).length >= 2);
});

test("student session requests are bound to the verified Telegram identity", () => {
  assert.match(api, /sessionStudent=await studentFromToken\(sessionHeader\)/);
  assert.match(api, /sessionTg=await telegramUser\(req\.headers\.get\("x-telegram-init-data"\)\|\|""\)/);
  assert.match(api, /Number\(sessionStudent\.telegram_user_id\)!==Number\(sessionTg\.id\)/);
  assert.doesNotMatch(api, /const bound=await db\("tm_students\?id=eq\."\+encodeURIComponent\(sessionStudent\.id\).*telegram_user_id:Number\(tg\.id\)/);
});

test("existing unlinked student requires one-time code in both UI flows", () => {
  assert.match(student, /id="registerInviteCode"/);
  assert.match(student, /id="loginInviteCode"/);
  assert.match(student, /call\('register',\{full_name,phone,date_of_birth,studio_id,invite_code\}\)/);
  assert.match(student, /call\('login',\{phone,date_of_birth,invite_code\}\)/);
  assert.match(student, /!window\.Telegram\?\.WebApp\?\.initData/);
});

test("master invite creation and reissue are wired to the protected API", () => {
  assert.match(api, /action==="create_student"/);
  assert.match(api, /action==="issue_student_invite"/);
  assert.match(api, /studio_id=eq\."\+encodeURIComponent\(st\.id\).*telegram_user_id=is\.null/);
  assert.match(master, /studentApi\('issue_student_invite',\{student_id:id\}\)/);
  assert.equal((master.match(/if\(b\.dataset\.studentInvite\)/g) || []).length, 1);
});

test("ambiguous phone records and inactive students cannot be linked", () => {
  assert.match(api, /sameMatches\.length>1/);
  assert.match(api, /PHONE_MATCH_AMBIGUOUS/);
  assert.match(api, /telegram_user_id=is\.null&status=eq\.active/);
  assert.match(api, /PHONE_ALREADY_REGISTERED/);
  assert.match(master, /s\.status==='active'&&!s\.telegram_user_id/);
});

test("durable rate limiter is called before registration and login", () => {
  assert.match(api, /rpc\/tm_consume_student_auth_rate_limit/);
  assert.ok((api.match(/studentAuthRateLimit\(Number\(tgUser\.id\)\)/g) || []).length >= 2);
  assert.match(sql, /security definer[\s\S]*set search_path = pg_catalog, private/i);
  assert.match(sql, /grant execute on function public\.tm_consume_student_auth_rate_limit[\s\S]*to service_role/i);
  assert.match(sql, /revoke all on function public\.tm_consume_student_auth_rate_limit[\s\S]*from public,anon,authenticated/i);
});

test("no pending status or production database endpoint is introduced", () => {
  assert.doesNotMatch(api, /status\s*:\s*["']pending["']/);
  assert.match(api, /SUPABASE_URL/);
  assert.match(sql, /DRAFT ONLY/);
});

// CI trigger: isolated security tests only; no production services or data.

// Re-run isolated CI after repository Actions permissions were restricted to read-only.
