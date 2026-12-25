# Database recovery references

Read-only snapshot of the live Supabase schema metadata on 2026-12-25.

- `database.types.ts` — generated TypeScript database types for `public` and `private`.
- `migration-history.json` — 51 applied migration versions and names.
- `object-inventory.json` — table/column inventory plus selected AI/CRM policies and triggers.

No row data, customer messages, credentials, access tokens, or secrets are included.

**Important limitation:** the Supabase migration-history endpoint exposes version/name metadata, not the historical SQL bodies. The GitHub master branch contained only two files under `supabase/migrations` and did not contain the deployed AI/CRM migration SQL. Therefore this folder is a schema-reference snapshot, not a complete set of replayable SQL migrations. Reconstructing migration SQL from the current catalog is a separate task and requires review before any application.
