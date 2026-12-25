# Ponytail — Supabase SQL migrations

Apply Ponytail FULL when reviewing or changing SQL migrations in this directory.

## Project ownership
- Confirm which product owns every table, function, policy, trigger, and migration before changing it.
- The migration currently present in this repository is named `20261009170000_inkos_session_reminders.sql` and belongs to the separate INK.OS project.
- Do not edit that INK.OS migration as part of Tattoo Manager work.
- Do not assume Tattoo Manager has a migration here; verify its actual schema and migration source before proposing database changes.

## Migration safety
- Inspect the current schema, policies, constraints, indexes, triggers, and all application/Edge Function callers before writing SQL.
- Prefer the smallest additive, reversible change. Avoid destructive operations, broad grants, disabling RLS, or weakening tenant isolation.
- Preserve backward compatibility during rollout; coordinate schema and application changes.
- Use explicit constraints and indexes where needed, and ensure SQL is safe to re-run only when the migration system expects idempotency.
- Never place secrets or production personal data in migrations.

## Verification
- Validate SQL syntax and affected schema contracts with the available tooling.
- For RLS or permission changes, verify both allowed and denied access paths.
- State clearly which database checks were actually run and which remain unverified. Do not claim a migration was deployed unless deployment was confirmed.
