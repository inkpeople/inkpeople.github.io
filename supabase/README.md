# Canonical Supabase Edge Functions project

The live source snapshot is mirrored into the standard Supabase CLI layout:

`supabase/functions/<function-slug>/index.ts`

- 22 functions from `recovery/function-manifest.json`.
- Four per-function Deno import maps restored from the snapshot.
- `supabase/config.toml` is a local recovery config; no production project reference or credentials are stored.
- Two legacy `inkos-*` functions already present in the repository base were left untouched and are not part of the 22-function Tattoo Manager snapshot.

Three handlers have a testability wrapper change compared with the archived source. The VK AI entrypoint additionally has two behavior-neutral TypeScript corrections discovered by Deno typechecking:
- `tattoo-manager-bot`: exported `handleTelegramWebhook`.
- `tattoo-manager-vk-ai`: exported `handleVkAiRequest`; two behavior-neutral TypeScript fixes were applied after Deno found a narrow Set type and a catch-scope variable error.
- `tattoo-manager-notifications`: moved the queued message text into the item-level scope and corrected a PostgREST-style call to the existing PostgreSQL tagged-template API.
- `tattoo-task-reminders`: added an explicit `Map<number, string>` tuple type for the birthday lookup.
- `tattoo-manager-ai`: guarded nullable Telegram identity in master/client context lookup.
- `tattoo-manager-vk-ai-test`: guarded missing `DATABASE_URL` and typed provider tuples.
- `vk-lead-form-webhook`: JSON-normalizes incoming lead metadata before `sql.json`.
- `vk-callback`: exported `handleVkCallback`, declares the EdgeRuntime type, and routes upstream calls through `SUPABASE_URL` (localhost by default in local recovery) rather than a hard-coded production URL.

Their runtime behavior is unchanged: `Deno.serve` starts only when the file is run as the function entrypoint (`import.meta.main`). The original, unmodified source remains in `recovery/edge-functions/`.

## Local checks

```sh
node scripts/verify-recovery-snapshot.mjs
deno fmt deno.json tests/ai-channel-integration.test.ts
deno check --no-lock supabase/functions/<slug>/index.ts
deno task test:channels
```

The CI workflow checks all 22 manifest entrypoints. Latest validation: [run 51764073364](https://github.com/inkpeople/inkpeople.github.io/actions/runs/51764073364) — source integrity passed, Deno format config passed, all 22 functions passed `deno check`, and synthetic channel tests passed. Tests intercept every outbound fetch and use synthetic credentials, identities, webhook events, and AI provider responses. They do not connect to live Supabase, VK, Telegram, or an external LLM.

## Scope of current synthetic coverage

- Telegram Bot: webhook secret validation, synthetic `/start` update, role-selection keyboard.
- Telegram AI analyzer: synthetic conversation, intent/entities/date/time extraction, and explicit proof that analysis does not claim calendar availability or create a booking.
- VK Callback API: synthetic `message_new` forwarding contract, event payload preservation, and mocked upstream.
- VK AI: service-auth and malformed-payload guards before any database access.

This is not a full end-to-end simulation of all 37 VK agent roles or a live booking. The VK orchestrator's PostgreSQL-backed decision path and the notification handler's delivery/CRM side effects require a disposable local database fixture; they are not represented as passed by these tests.

No deployment, migration application, real message delivery, or merge to `master` is part of this workflow.
