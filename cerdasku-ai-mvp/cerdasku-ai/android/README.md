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

The **Latihan**, **UMPTN**, and **OSN** tabs read the offline shared catalogue at `../content/exam-bank.json` (bundled as an Android asset at build time). The catalogue offers grade/subject filters and answer checking for 90 examples per school grade, 93 PTN examples, and 102 OSN examples. It includes 384 numerical variants of 64 concepts plus individually written examples; it is not a complete curriculum or official historical archive. All content remains an original draft that needs teacher review. General and quick solutions appear side by side with play/pause, manual stepping, explicitly authored how/why links, and applicability conditions; the trick screen carries the exact selected question. With system animations disabled, steps remain manual. Missing mappings are not invented. See `../demo/README.md` for sourcing and updating the catalogue.

Android progress counts actual attempts from both short practice and catalogue questions during the demo session. The first correct answer for each question earns 10 XP once; accuracy is correct answers divided by attempts, not a mastery estimate. Counts may survive activity recreation but can be lost when the app closes; selected answers are not stored in this progress record. Android does not yet have persistent history, streaks, review scheduling, or synchronization to Supabase. The web demo separately stores local progress and review dates in its browser. Because the answer keys are drafts, these numbers are prototype feedback rather than official assessment.

There are **no bundled human voice recordings**: the shared `../content/human-audio.json` manifest is empty. Students can select separate human-recorded audio for each side via the document picker and play, pause, or remove it; selected files have no timing cues. The app does not upload files; a chosen document provider may perform its own cloud synchronization. Selections are temporary and may be lost on process or configuration changes. Media playback stops or pauses on navigation/background.

The app can package future licensed human recordings for shared catalogue items. When a recording has authored cues and a matching duration, its MediaPlayer position drives the matching comparison stage; manual step controls pause audio. Reduced-motion settings keep steps manual, and a duration mismatch disables synchronization. Transcript and narrator/license credits are available for bundled recordings. Assets must be stored uncompressed for `openFd`; CI checks this using an unreferenced silent fixture, not a human recording. See `../demo/README.md` for the manifest, rights and review requirements. The app cannot verify the speaker, recording quality, content, timing, or rights, and it never substitutes text-to-speech. Licensed recordings and human review still need to be supplied; test real recordings on Android devices before release.

The anon key is a public project key, not a secret; security must come from RLS and server-side functions. Never put the Supabase `service_role` key or an LLM API key in Android. The current Compose demo uses local sample questions; wire a signed-in user's access token into `SupabaseRest.fetchSubjects`, `getQuestion`, and `submitAnswer` when implementing the login/session flow. Store refresh tokens with Android Keystore-backed encrypted storage in production.

## Supabase data flow

- Auth: `signUp` creates a `profiles` row through the `on_auth_user_created` database trigger.
- Question prompt: call RPC `get_question_for_student`; it deliberately omits the answer and explanation.
- Submit: call RPC `submit_answer`; it grades on the server, records the attempt, updates mastery, and awards first-correct XP. Do not insert attempts or trust a client-side answer key.
- AI: call your secured backend API with the Supabase access token. LLM credentials stay on the server.

`SupabaseRest.kt` uses Android's built-in `HttpURLConnection`; move networking behind a repository/ViewModel and add robust token refresh, retry, telemetry, and offline caching before release.
