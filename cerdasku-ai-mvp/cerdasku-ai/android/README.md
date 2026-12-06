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

The original CerdasKu visual system uses a warm header, course cards, session progress, and an optional three-step guide. The guide can be dismissed and reopened with the question-mark button; its visibility survives activity recreation but is not a permanent preference. The home cards link to the existing local catalogues and four short-practice examples. The illustration in `app/src/main/res/drawable/jelajah_belajar.jpg` was generated for this project and matches the web copy; no Justinmind/TrackTV artwork, code, or branding is bundled. This is still a local demo, without a working login, account, AI tutor, or sync flow on Android.

The **Latihan**, **UMPTN**, and **OSN** tabs read the offline shared catalogue at `../content/exam-bank.json` (bundled as an Android asset at build time). The catalogue offers grade/subject filters and answer checking for 90 examples per school grade, 93 PTN examples, and 102 OSN examples. It includes 384 numerical variants of 64 concepts plus individually written examples; it is not a complete curriculum or official historical archive. All content remains an original draft that needs teacher review. General and quick solutions appear side by side with play/pause, manual stepping, explicitly authored how/why links, and applicability conditions; the trick screen carries the exact selected question. With system animations disabled, steps remain manual. Missing mappings are not invented. See `../demo/README.md` for sourcing and updating the catalogue.

Android progress counts actual attempts from both short practice and catalogue questions during the demo session. The first correct answer for each question earns 10 XP once; accuracy is correct answers divided by attempts, not a mastery estimate. Counts may survive activity recreation but can be lost when the app closes; selected answers are not stored in this progress record. Android does not yet have persistent history, streaks, review scheduling, or synchronization to Supabase. The web demo separately stores local progress and review dates in its browser. Because the answer keys are drafts, these numbers are prototype feedback rather than official assessment.

The comparison screen offers **Indonesian text-to-speech** for the authored connection between the two methods; no human recording is needed. The worked `x² − 7x + 10` example, six related variants and the short quadratic sample contain detailed derivations; other items clearly say when only a short connection is available. The written explanation and narration are drafts that require teacher review. The device must have a working TTS engine and Indonesian voice data installed/enabled; otherwise the app shows a status and retains the text. Pronunciation, offline availability, and any network processing depend on the selected device TTS engine. For the detailed examples, mathematical expressions are also written in spoken words.

Playback is opt-in and provides pause, resume and stop. Android's TTS API has no native pause, so resuming repeats the current section from its beginning. Highlights advance on utterance-start callbacks, not estimated timings; when system animation is disabled, follow the text manually. Manual stage changes, navigation, audio focus loss and app backgrounding pause or stop speech. Test actual audio and pronunciation on Android devices; the JVM unit tests and APK build do not emulate an installed TTS voice.

Optional user-selected or bundled recordings remain separate from TTS. The `../content/human-audio.json` manifest is empty; no recording is required. A selected document stays temporary and the app does not upload it, although its document provider may synchronize it. Future licensed recordings require review, rights, transcript and valid timing cues. The existing MediaPlayer and uncompressed asset checks apply only to those optional recordings; TTS is not represented as human audio. See `../demo/README.md` for details.

The anon key is a public project key, not a secret; security must come from RLS and server-side functions. Never put the Supabase `service_role` key or an LLM API key in Android. The current Compose demo uses local sample questions; wire a signed-in user's access token into `SupabaseRest.fetchSubjects`, `getQuestion`, and `submitAnswer` when implementing the login/session flow. Store refresh tokens with Android Keystore-backed encrypted storage in production.

## Supabase data flow

- Auth: `signUp` creates a `profiles` row through the `on_auth_user_created` database trigger.
- Question prompt: call RPC `get_question_for_student`; it deliberately omits the answer and explanation.
- Submit: call RPC `submit_answer`; it grades on the server, records the attempt, updates mastery, and awards first-correct XP. Do not insert attempts or trust a client-side answer key.
- AI: call your secured backend API with the Supabase access token. LLM credentials stay on the server.

`SupabaseRest.kt` uses Android's built-in `HttpURLConnection`; move networking behind a repository/ViewModel and add robust token refresh, retry, telemetry, and offline caching before release.
