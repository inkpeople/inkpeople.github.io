# Ponytail — repository-wide development rules

Use Ponytail FULL for engineering work in this repository.

## Project boundaries
- This repository hosts multiple separate projects. Identify the exact target before editing.
- Tattoo Manager lives in `tattoo-manager-v2/` and its backend lives in `supabase/functions/tattoo-manager-api/`.
- INK.OS files and the `inkos-*` Supabase functions are a separate project. Do not modify, merge, rename, or migrate them as part of Tattoo Manager work.
- Music-Team is a separate protected project and is not part of this repository's Tattoo Manager scope.
- Do not infer that similarly named files, shared hosting, or shared Supabase infrastructure make projects interchangeable.
- If a requested change crosses project boundaries or the target is ambiguous, stop and clarify before editing.

## Ponytail FULL workflow
- First inspect the relevant implementation, callers, shared contracts, database schema/migrations, tests, and deployment configuration.
- Make the smallest complete change that solves the requested problem. Reuse existing patterns and dependencies.
- Avoid speculative refactors, unnecessary abstractions, wrappers, dependencies, generated boilerplate, and unrelated formatting.
- Update all affected callers and tests when changing an API, data shape, or shared behavior.
- Do not trade correctness, validation, security, privacy, accessibility, or error handling for fewer lines.

## Security and data integrity
- Treat browser input, webhook payloads, external API responses, and database values as untrusted.
- Preserve server-side authentication and authorization, tenant isolation, least privilege, and RLS.
- Never expose service-role keys, bot tokens, signing keys, or other secrets in frontend assets, source control, logs, or client responses.
- Keep database changes backward-compatible where possible; use explicit, reviewed migrations for required schema changes.
- Preserve existing calendar, CRM, finance, student/client cabinet, booking, and notification behavior unless explicitly asked to change it.

## Verification and delivery
- For security, authorization, money, parsing, database, or notification changes, add/update focused tests or meaningful assertions.
- Run the narrowest relevant tests, type checks, and builds available. State exactly what ran and what did not.
- Never claim a test, deployment, or live check passed unless it actually ran.
- Finish with a concise summary, verification status, unverified areas, and remaining risks.

## Agent Reach skill
- The repository-local Agent Reach skill is installed at `.agents/skills/agent-reach/SKILL.md` (upstream v1.6.3).
- When a task requires reading/searching public or platform-specific content from supported social, video, community, or developer platforms, consult this skill and its references before choosing a retrieval route.
- Prefer already available native tools for public information; use Agent Reach only to fill gaps or when the task specifically requires its platform capabilities.
- Agent Reach is read-only: never post, comment, like, message, or perform other write actions through it.
- Do not claim the Agent Reach CLI/MCP is installed or configured on a machine merely because these skill files exist in the repository. Local runtime installation is a separate step requiring a supported terminal environment and user authorization.

