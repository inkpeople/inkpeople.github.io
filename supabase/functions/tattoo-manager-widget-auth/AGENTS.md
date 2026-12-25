# Tattoo Manager widget authentication

- This function is part of Tattoo Manager only.
- Authenticate Telegram Mini App init data using the official HMAC validation algorithm and enforce freshness.
- Issue only short-lived, read-only widget sessions after verifying the Telegram user owns exactly one studio.
- Never expose service-role keys or bot tokens. Do not write to the database.
- Keep CORS restricted to the published Tattoo Manager web origin.
