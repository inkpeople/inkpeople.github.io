# Student portal hardening — review package

Status: prepared in an isolated GitHub branch; not deployed and not applied to any database.

## Findings confirmed against deployed Edge Function v14 and repository master

- tattoo-student-portal has verify_jwt=false; Telegram Mini App authentication is therefore the application's responsibility.
- The deployed register and login actions previously allowed missing Telegram initData. Existing student records could be linked by phone + date of birth alone.
- Login had no rate limit. Registration used an in-memory isolate-local Map, which is not durable or shared between Edge Function isolates.
- Telegram initData was accepted for 24 hours.
- Student session tokens last 30 days and are HMAC signed. This branch retains that lifetime; database status is checked on each session request.
- tm_students.status permits only active, paused, and completed. No pending state is introduced.
- Master cabinet UI is tattoo-manager-v2/index.html. It creates students with name, phone, date of birth and notes, but did not expose a student invitation code.
- No separate learner-facing registration/login/cabinet UI was found in the repository. client.html is the client cabinet, not the student cabinet.

## Proposed code changes in this branch

1. Require valid Telegram initData for self-registration and login; reject missing/invalid identity.
2. Require initData no older than 10 minutes for registration, login and invite-code linking. Preserve the existing 24-hour check for routine master/student API requests so an already-open Mini App does not suddenly stop working after ten minutes.
3. New self-registrations bind the verified Telegram ID at insert time.
4. Existing master-created records require a one-time invitation code to bind. Phone + birth date alone no longer grants access.
5. Consume invitation codes atomically by matching the code and telegram_user_id IS NULL, then rotate the code.
6. Reject Telegram IDs already bound to another student, including across studios. Apply a durable 5-attempt / 10-minute limit keyed by a SHA-256 hash of verified Telegram ID through a narrowly granted service-role RPC.
7. Add a master-only copy one-time link code control to the student detail view.

## Database draft

supabase/drafts/student-auth-rate-limit.sql is a draft only. It creates a private rate-limit table and a SECURITY DEFINER RPC with fixed search_path; client roles receive no table or function privileges, and EXECUTE is granted only to service_role. This SQL has not been run.

## Interface contract still required

The learner-facing UI is not present in this repository. Before deployment, it must be located or added and updated to:
- include Telegram WebApp initData on every register/login request;
- collect an invitation code when a master-created student record already exists but is not linked;
- show a clear code-required / code-invalid-or-already-used state;
- store the returned session token securely for the current app flow and send it as x-student-session;
- never treat phone + date of birth as sufficient proof of account ownership.

The master UI copy-code control is prepared, but the student-side form is not wired because its source was not found. This is an explicit integration blocker, not a passed check.

## Static verification checklist

- [x] no optional Telegram bypass in register/login code path
- [x] register/login/invite-link initData maximum age is 600 seconds; routine API requests retain the existing 24-hour window
- [x] phone + birth date alone cannot link an existing record
- [x] invitation code is single-use and rotated after linking
- [x] rate limiting uses a database RPC, not an isolate-local Map
- [x] no pending status or status CHECK migration added
- [x] no production DB changes, function deployment, merge, or notification sent
- [ ] Deno typecheck / lint in a configured local Supabase project
- [ ] test UI flow against isolated synthetic data
- [ ] confirm invitation code delivery and session storage in learner UI
- [ ] review rate-limit SQL with a local disposable database and verify grants
- [ ] review complete diff before any production action

## Rollout boundary

This branch is not production-ready until the learner UI is located and integrated, the SQL draft is tested locally, and end-to-end tests pass. No deployment or migration is authorized by this branch preparation.
