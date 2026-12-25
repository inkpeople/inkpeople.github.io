# Student portal hardening — review package

Status: prepared in isolated GitHub branch; not deployed and not applied to any database.

## Findings confirmed against deployed Edge Function v14 and repository master

- `tattoo-student-portal` has `verify_jwt=false`; Telegram Mini App authentication is therefore verified inside the function.
- The deployed register and login actions previously allowed missing Telegram initData. Existing student records could be linked by phone + date of birth alone.
- Login had no durable rate limit. Registration used an isolate-local in-memory Map.
- Telegram initData was accepted for 24 hours.
- Student session tokens last 30 days and are HMAC signed. This branch retains that lifetime; database status is checked on each session request.
- `tm_students.status` permits only `active`, `paused`, and `completed`. No `pending` state is introduced.
- The learner-facing UI was found at `tattoo-manager-v2/student.html`; `client.html` is a separate client cabinet.
- The master cabinet is `tattoo-manager-v2/index.html`. It creates student records and now exposes the one-time invite code immediately after creation.

## Prepared code changes in this branch

1. Require valid Telegram initData for self-registration and login; reject missing/invalid identity.
2. Require initData no older than 10 minutes for registration, login and invite-code linking. Preserve the existing 24-hour check for routine master/student API requests.
3. New self-registrations bind the verified Telegram ID at insert time.
4. Existing master-created records require a one-time invitation code to bind. Phone + birth date alone no longer grants access.
5. Consume invitation codes by matching the code and `telegram_user_id IS NULL`, then rotate the code.
6. Reject Telegram IDs already bound to another student and reject ambiguous duplicate phone matches. Apply a durable 5-attempt / 10-minute limit keyed by a SHA-256 hash of verified Telegram ID through a narrowly granted service-role RPC.
7. Update `student.html`: add optional invite-code fields to registration and login, send the code to the corresponding API action, block first-time auth outside Telegram, and show understandable errors for missing/invalid/used codes and expired Telegram auth.
8. Update the master cabinet's student-creation action: copy the returned one-time invite code to clipboard, with a manual-copy fallback.
9. Add a master-only reissue action for existing active, unlinked students. It verifies studio ownership, refuses already-linked or inactive students, rotates the code, and returns it once; the student detail view exposes the control. Master-side creation also rejects duplicate phone numbers within the same studio.

## Database draft

`supabase/drafts/student-auth-rate-limit.sql` is a draft only. It creates a private rate-limit table and a SECURITY DEFINER RPC with fixed search_path; client roles receive no table or function privileges, and EXECUTE is granted only to `service_role`. This SQL has not been run.

## Interface compatibility

- The learner UI continues to send `x-telegram-init-data` and `x-student-session`. Every session request now requires a valid Telegram identity matching the already-linked student; old unlinked sessions cannot silently bind themselves.
- Registration sends `full_name`, `phone`, `date_of_birth`, `studio_id`, and optional `invite_code`.
- Login sends `phone`, `date_of_birth`, and optional `invite_code`.
- New self-registration does not require an invite code; an existing unlinked master-created record does.
- The master creates the learner record and receives the generated code from the API response. If it is lost, the master can issue a fresh code for an unlinked student; the previous code is invalidated. Already-linked student records cannot receive a new invite code.
- Existing learner content, navigation, homework, lessons, progress, and 30-day session storage were not redesigned.

## Static verification checklist

- [x] learner source located and confirmed distinct from client cabinet
- [x] student register/login forms contain invite-code inputs
- [x] UI sends invite_code with register and login requests
- [x] UI blocks first-time registration/login when Telegram initData is absent
- [x] UI maps auth and invite-code errors to understandable messages
- [x] master student-creation flow exposes and copies the returned invite code
- [x] master can reissue a code for an existing active, unlinked student; action checks studio ownership and refuses linked/inactive records
- [x] duplicate phone records are rejected instead of ambiguously selecting one student
- [x] no optional Telegram bypass in register/login code path
- [x] register/login/invite-link initData maximum age is 600 seconds; routine API requests retain the existing 24-hour window
- [x] phone + birth date alone cannot link an existing record
- [x] invitation code is single-use and rotated after linking
- [x] rate limiting uses a database RPC, not an isolate-local Map
- [x] private schema, rate-limit table, and RPC are not directly accessible to anon/authenticated roles
- [x] no pending status or status CHECK migration added
- [x] no production DB changes, function deployment, merge, or notification sent
- [x] Deno typecheck for the Edge Function in GitHub Actions
- [x] Playwright Chromium browser smoke test with Telegram-present and Telegram-absent mocks
- [x] isolated PostgreSQL 16 execution of the rate-limit SQL test, including RPC behavior and ACL checks
- [x] repository static regression tests
- [x] complete branch diff enumerated against master
- [x] integration-test Telegram-style signed initData and registration / invite-link / login flows against a disposable local Supabase stack with synthetic data (GitHub Actions run #19); this is not a real Telegram bot/account or hosted Supabase test
- [ ] independent security review of the final diff before any production action
- [ ] real Telegram Mini App / bot validation in a controlled test account
- [ ] validation against a separate hosted Supabase staging project, if available without affecting production

## Rollout boundary

The branch is a review candidate, not production-ready. The latest GitHub Actions run (#19) passed all four jobs: Edge/static, browser smoke, isolated SQL, and integration against a disposable local Supabase stack. The integration harness generated Telegram-style signed initData using a synthetic test bot token and exercised invalid signature, expired initData, self-registration, identity binding, invite-code linking/reuse, ambiguous phone matching, and database-backed rate limiting. This does not constitute a test with a real Telegram bot/account or a hosted Supabase project. Browser checks use Telegram WebApp mocks. The SQL migration remains a draft and has not been applied to any live database. No deployment, migration, merge, or production data change is authorized by this branch preparation.

## Test execution log — 2026-12-25

- Passed 14/14 direct static assertions against the current branch sources.
- Passed 7/7 repository static regression tests in an isolated JavaScript harness using the fetched branch files.
- Passed JavaScript syntax parsing for all 5 inline script blocks in the learner and master pages after fixing a pre-existing malformed spread in the learner request headers. The same malformed header expression was present on `master`; the fix exists only in this branch.
- GitHub Actions run #14 passed in full: https://github.com/inkpeople/inkpeople.github.io/actions/runs/51755310252 (commit `6460fb064995115395a8398436a9c1b80bb850bc`).
- `edge-and-static`: passed `deno check --no-lock` and `node --test tests/student-portal-hardening.test.mjs`.
- `browser-smoke`: installed Playwright + Chromium and passed `node tests/student-portal-ui.smoke.mjs`; Telegram WebApp methods were mocked, so this is not a test inside the real Telegram client.
- `sql-isolated`: passed `tests/student-portal-rate-limit.sql` against a disposable PostgreSQL 16 test database, including the rate-limit RPC and privilege checks.
- Earlier workflow attempts #11–#13 failed; run #14 is the latest run and passed all 3 jobs.
- No live Supabase project, production database, real student record, notification, or Telegram bot was used by these checks.

## Newly found and corrected during test preparation

- The learner page request-header object had a missing spread operator before the Telegram initData header. That syntax error existed on the base branch and prevented the inline learner script from parsing. It is corrected on this feature branch.
- Previously issued student sessions could have silently bound a Telegram identity during a GET request. The session path now requires a valid Telegram initData header and an exact match to the student record's already-bound Telegram ID; it no longer auto-binds from an old session.
- The master UI now has exactly one reachable invite-reissue handler; it calls the master-only API action that rotates the code for an unlinked student.


## Updated test execution log — GitHub Actions run #19

- Latest validated branch commit: `06dc3be665f442613295d0e2fb2a33a074f5b7bc`.
- Workflow run #19 completed successfully: https://github.com/inkpeople/inkpeople.github.io/actions/runs/51756904279.
- All four jobs passed:
  - `edge-and-static`: Deno type-check and Node regression tests.
  - `browser-smoke`: Playwright + Chromium UI smoke tests with Telegram WebApp mocks.
  - `sql-isolated`: SQL rate-limit tests against disposable PostgreSQL 16, including RPC behavior and access-control checks.
  - `supabase-edge-integration`: disposable local Supabase stack, synthetic schema, local rate-limit SQL draft, and Edge Function integration tests.
- Integration scenarios passed: invalid Telegram signature rejected; initData older than 600 seconds rejected; self-registration binds Telegram identity; same identity can log in; another identity cannot claim the linked student; master-created student requires a one-time invite; invite is consumed and cannot be reused; ambiguous phone match is rejected; sixth attempt is rate-limited.
- The integration workflow uses `TELEGRAM_BOT_TOKEN=integration-test-only-not-a-real-telegram-token` generated in the ephemeral runner. It is not a production secret and is not committed as a real bot token.
- Workflow run #19 validates the current branch commit and replaces run #14 as the latest complete CI result. Earlier failures are retained in GitHub Actions history and are not represented as current failures.
- GitHub compare against `master`: 12 files, 716 additions, 7 deletions, 723 changed lines; branch is 48 commits ahead and 0 behind at the time of this documentation update.
- The SQL file remains a draft. No live Supabase database, real Telegram bot/account, production student record, client, booking, finance record, or production notification was used.
- Documentation correction: previous sections that described the isolated Supabase integration as pending are superseded by this run #19 log. Real Telegram / hosted Supabase validation and independent security review remain pending.

## Documentation review — 2026-12-25

- [x] report updated to include run #19 and all four successful jobs
- [x] stale integration-pending statement corrected
- [x] synthetic Telegram token and local-only test boundary documented
- [x] current compare statistics recorded
- [x] production rollout restrictions retained
- [ ] independent security review and real-environment validation remain open
