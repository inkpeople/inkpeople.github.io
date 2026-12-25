# Ponytail — Supabase

Apply Ponytail FULL to Supabase-related engineering work.

## Before changing anything
- Identify the target product and inspect the relevant Edge Functions, migrations, database callers, policies, secrets/configuration assumptions, and tests.
- Tattoo Manager's current backend entry point is `functions/tattoo-manager-api/`.
- The `inkos-*` functions and existing `inkos_*` migration(s) belong to the separate INK.OS project. Do not change them during Tattoo Manager work.
- Do not assume a migration belongs to Tattoo Manager merely because it is under this directory. Confirm its tables, callers, and project ownership first.

## Security
- Preserve RLS, tenant isolation, least-privilege access, and server-side authorization.
- Never trust client-provided role, studio, owner, or user identifiers without verifying them against the authenticated identity and authorized records.
- Keep service-role credentials and other secrets server-side only.
- Use parameterized SQL, validate untrusted inputs at boundaries, constrain payload sizes, and avoid leaking internal errors or personal data.
- Preserve API/data contracts, idempotency, and notification semantics unless a coordinated change is explicitly required.

## Minimal complete changes
- Reuse the current Supabase/Deno/PostgREST/SQL patterns and dependencies.
- Avoid unrelated schema changes, broad policy grants, unnecessary abstractions, and destructive migrations.
- For schema changes, inspect every affected caller and provide a safe migration/rollback strategy where appropriate.
- Add focused tests or meaningful assertions for auth, permissions, SQL, money, parsing, and notification logic.
- Report checks actually run and clearly identify anything not verified.
