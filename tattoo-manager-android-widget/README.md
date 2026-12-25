# Tattoo Manager Android home-screen widget

Standalone Android app and 4×4 resizable home-screen widget for the existing Tattoo Manager project.

## Security model

- The Android app never contains a Supabase service-role key or Telegram bot token.
- The master opens the connection page inside the authenticated Telegram Mini App.
- The auth Edge Function validates Telegram init data, checks that the Telegram account owns exactly one Tattoo Manager studio, and issues a seven-day read-only widget token.
- The token and cached widget snapshot are encrypted with an AES-GCM key held by Android Keystore.
- The data Edge Function verifies the token and re-checks studio ownership on every request.
- The data function only performs scoped GET requests. It does not update records, trigger notifications, or write to queues. Unread-message counts and a live AI-agent health indicator are not yet exposed by a verified read-only contract; the widget currently links to those sections in the app rather than showing invented counts.
- The widget refreshes on demand and periodically (WorkManager minimum interval: 15 minutes). Android may delay background work due to battery optimizations.

## Backend deployment

Deploy these two new functions to the same Supabase project as the current tattoo-manager-api:

- tattoo-manager-widget-auth
- tattoo-manager-widget-data

They use existing server-side environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and TELEGRAM_BOT_TOKEN.

For both new functions, disable Supabase gateway JWT verification because each function performs its own authentication:
verify_jwt = false.

Do not change the existing tattoo-manager-api or any other Edge Function configuration. Do not run migrations.

## Connect page

Publish tattoo-manager-v2/widget-connect.html with the web app. Open it from inside the authenticated Tattoo Manager Telegram Mini App. After Telegram identity validation it opens the Android app through the ramzestattoomanager://widget?token=... deep link.

The token is scoped to read-only widget data and expires after seven days. Reopen the connect page to renew it.

## Build

Open the tattoo-manager-android-widget directory as a project in Android Studio (JDK 17, Android SDK 35), sync Gradle, then choose Build → Build Bundle(s) / APK(s) → Build APK(s). The CI workflow also runs the Android debug build. On a successful pull-request check, CI uploads the debug APK as the artifact tattoo-manager-widget-debug-apk for seven days. The APK is not committed to the repository.
