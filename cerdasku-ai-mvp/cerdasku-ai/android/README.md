# Android MVP — CerdasKu AI

Android Studio project using Kotlin + Jetpack Compose. The initial screens are a local demo so the experience can be explored before Supabase is configured. `data/SupabaseRest.kt` contains a small REST/Auth client for the Supabase schema and safe question RPCs.

## Run

1. Open the `android/` directory in Android Studio (JDK 17, Android SDK 35).
2. Create `android/local.properties` (do not commit it) with:
   ```properties
   sdk.dir=/path/to/your/Android/Sdk
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
   ```
3. Sync Gradle and run the `app` configuration on an emulator/device.

The **UMPTN** and **OSN** tabs read the offline shared catalogue at `../content/exam-bank.json` (bundled as an Android asset at build time). It currently contains original draft examples, not official historical questions. Both general and quick solutions are shown, including the limits of the shortcut; a teacher should review the content. See `../demo/README.md` for sourcing and updating the catalogue.

The anon key is a public project key, not a secret; security must come from RLS and server-side functions. Never put the Supabase `service_role` key or an LLM API key in Android. The current Compose demo uses local sample questions; wire a signed-in user's access token into `SupabaseRest.fetchSubjects`, `getQuestion`, and `submitAnswer` when implementing the login/session flow. Store refresh tokens with Android Keystore-backed encrypted storage in production.

## Supabase data flow

- Auth: `signUp` creates a `profiles` row through the `on_auth_user_created` database trigger.
- Question prompt: call RPC `get_question_for_student`; it deliberately omits the answer and explanation.
- Submit: call RPC `submit_answer`; it grades on the server, records the attempt, updates mastery, and awards first-correct XP. Do not insert attempts or trust a client-side answer key.
- AI: call your secured backend API with the Supabase access token. LLM credentials stay on the server.

`SupabaseRest.kt` uses Android's built-in `HttpURLConnection`; move networking behind a repository/ViewModel and add robust token refresh, retry, telemetry, and offline caching before release.
