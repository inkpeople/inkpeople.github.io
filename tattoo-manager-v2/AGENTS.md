# Ponytail — Tattoo Manager frontend

Apply the Ponytail FULL workflow to all changes in this directory.

## Core approach
- Act like a pragmatic senior engineer: make the smallest complete change that solves the actual problem.
- Before editing, inspect the relevant code, all callers, shared state, event handlers, data contracts, tests, and deployment assumptions.
- Reuse the existing structure, conventions, helpers, and dependencies. Do not introduce abstractions, wrappers, dependencies, configuration, or boilerplate without a concrete need.
- Keep the diff focused. Do not reformat or rewrite unrelated code.
- Fix all affected callers and tests when changing a contract; do not leave compatibility gaps.

## Correctness and safety
- Preserve existing product behavior and established contracts for the calendar, CRM, finance, student cabinet, client cabinet, Telegram/VK integrations, and notifications.
- Do not weaken authentication, authorization, input validation, privacy boundaries, or error handling to make a change easier.
- Treat browser/client input and data returned by external services as untrusted. Validate at the boundary and render user-provided content safely.
- Never put secrets, service-role credentials, bot tokens, or private keys in frontend code, HTML, commits, logs, or client-visible configuration.
- Preserve accessibility, responsive behavior, and existing mobile/Telegram WebApp behavior.

## Verification
- For non-trivial logic, parsing, money, permissions, or security changes, add or update focused tests or a meaningful self-check.
- Run the narrowest relevant checks available; report exactly what ran and what could not be run.
- Do not claim a test, build, deployment, or manual check passed unless it was actually executed.

## Delivery
- Summarize the behavior changed and the verification performed.
- State anything not checked and any remaining risk.
