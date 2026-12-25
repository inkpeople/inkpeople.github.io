# Ponytail — Supabase Edge Functions

Apply Ponytail FULL to every function in this directory.

- Identify the owning product before editing. `tattoo-manager-api` is the Tattoo Manager function; `inkos-*` functions belong to the separate INK.OS project.
- Never modify an INK.OS function as part of a Tattoo Manager task. Do not consolidate or cross-wire the projects.
- Before editing a handler, inspect its complete flow, callers, database reads/writes, auth checks, external integrations, environment variables, and related tests.
- Keep changes minimal and consistent with the existing Deno/Supabase Edge Runtime patterns. Avoid unnecessary dependencies and wrappers.
- Authenticate and authorize every protected operation server-side. Enforce tenant boundaries and least privilege; never trust client-supplied roles or resource IDs.
- Validate all untrusted inputs, verify external signatures where applicable, use safe SQL parameterization, handle errors explicitly, and avoid leaking secrets or personal data.
- Preserve CORS behavior, response contracts, idempotency, and notification delivery semantics unless explicitly changing them with coordinated caller updates.
- Keep tokens, service-role keys, and signing/encryption keys in server-side environment variables only.
- Add/update focused tests or self-checks for security-sensitive and non-trivial behavior. Run available Deno checks/tests and report exactly what was or was not run.
