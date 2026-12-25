# Ponytail — Tattoo Manager Edge Function

Apply the Ponytail FULL workflow to changes in this directory.

## Core approach
- Make the smallest complete change that solves the actual problem.
- Before editing, inspect the full relevant handler, its callers, database queries, shared helpers, deployed configuration assumptions, and related tests/migrations.
- Reuse the existing Supabase Edge Runtime, Deno, PostgREST/SQL patterns, and established response/error contracts. Avoid unnecessary dependencies and abstractions.
- Keep the diff focused; do not rewrite unrelated handlers or reformat large files.

## Security is non-negotiable
- Treat every request, Telegram/VK payload, header, query parameter, and database value as untrusted.
- Verify identity and authorization server-side for every protected operation. Never trust client-supplied role, studio, owner, or user identifiers without binding them to the authenticated identity and authorized records.
- Preserve tenant isolation and least privilege. Scope reads and writes by the authorized studio/user; do not broaden service-role access or bypass RLS as a shortcut.
- Validate Telegram WebApp init data/signatures and freshness where applicable. Apply equivalent verification to other external identity sources.
- Keep secrets in server-side environment variables only. Never log tokens, credentials, personal client data, or sensitive payloads.
- Validate inputs, constrain payload sizes, use safe SQL parameterization, handle failures explicitly, and avoid leaking internal errors or secrets in responses.
- Preserve idempotency, notification delivery semantics, and existing database/API contracts unless the task explicitly requires a coordinated migration.

## Verification
- For auth, permissions, SQL, money, parsing, or notification changes, add/update focused tests or meaningful assertions.
- Check affected callers and database schema/migrations before changing query fields or response shapes.
- Run available Deno/tests/type checks for the affected function; state clearly if execution was unavailable.
- Never claim deployment or live verification unless it actually occurred.

## Delivery
- Summarize the change and checks performed.
- State anything not checked and any remaining risk.
