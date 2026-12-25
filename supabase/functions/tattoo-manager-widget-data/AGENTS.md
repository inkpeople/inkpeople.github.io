# Tattoo Manager widget data

- This function is part of Tattoo Manager only.
- Accept only the narrowly scoped signed widget token issued by tattoo-manager-widget-auth.
- Re-check studio ownership on every request.
- All database access must be read-only and studio-scoped.
- Never return client contact details, private notes, tokens, or service credentials.
- Do not trigger notifications, queue messages, update last-seen fields, or mutate any database records.
