# Android MVP — CerdasKu AI

Android Studio project using Kotlin and Jetpack Compose. The offline example catalogue is bundled from `../content/exam-bank.json`; its 465 questions and 10 OSN materials are original drafts requiring teacher review, not an official exam archive. The original CerdasKu interface uses its own illustration, not Justinmind/TrackTV artwork or code.

## Run

Open `android/` in Android Studio with JDK 17 and Android SDK 35. The build defaults to the connected CerdasKu Supabase project and its **public publishable** key. An alternative project can be specified in untracked `android/local.properties`:

```properties
sdk.dir=/path/to/Android/Sdk
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Never put a secret or service-role key in an APK. Gradle rejects the common `sb_secret_` and legacy `service_role` key formats; this is not a substitute for a secret scan and RLS. The publishable key is deliberately public.

## Account, offline practice and privacy

**Progres → Akun** offers optional Supabase email signup and password login. Guest practice stays separate in the current Android session and is never uploaded automatically. Once initial account sync succeeds, a learner can explicitly import the guest summary once; that summary has no fabricated historical dates. Account attempts are persisted as separate UUID events in app-private preferences and synchronized with the same RLS-protected Supabase table as web. Duplicate retries are ignored, and independent device events are combined rather than overwriting counts. First-correct XP is calculated from the combined example history.

The event includes user ID, question ID, correct/incorrect, local date and timestamp; it does **not** include the chosen option. A guest import contains counts/first-correct flags. App backup is disabled. Cache is separated by account and retained after logout so offline work can be retried after logging back into the same account. Tokens are in memory only (survive activity rotation via ViewModel, not process death); the learner must sign in again after the app is closed. Online attempts, network reconnection, or the manual button trigger sync. If local persistence fails, the UI warns that pending work exists only in memory. Logout targets only this session, not other devices; logging out offline can leave that server session unrevoked. On a shared device, sign out and understand that the app-private progress cache remains. The prototype does not yet provide self-service cloud-data deletion; an operator must delete the auth account/data, and a production release needs a user-facing deletion and retention policy.

The connected project currently uses `localhost` as its auth site URL and has no custom SMTP configured. Email delivery and confirmation redirects must be configured and tested before public signup works reliably; after following an existing confirmation link, return to the app and sign in. No real-account end-to-end signup has been verified in this sandbox.

The catalogue is assessed **on the device** and its synchronized event data, XP and accuracy are self-reported and modifiable. They are not official grades, not `profiles.xp`, and do not use the server-graded `submit_answer` RPC. The separate server-graded question/RPC interface in `SupabaseRest.kt` is not wired to these offline example screens. Do not use example progress for grading or selection. Android currently displays total counts/accuracy but not the web's daily chart or review schedule; web/Android dates come from their respective device clocks. Tutors and the admin dashboard remain prototypes, not connected AI or an admin service.

## Two solutions and Indonesian speech

General and quick solutions remain side by side with authored links, conditions and direct Android `TextToSpeech`; no human recording is required. The detailed quadratic example and variants, 36 further examples across six concepts, three OSN materials, and the short quadratic sample contain written derivations and spoken wording. Other entries identify their shorter relationships as summaries. All content and narration still require teacher review.

An enabled Indonesian TTS engine and voice data are required. Missing engines/voices produce a visible fallback while text remains available. Playback is opt-in with pause/resume/stop. Android TTS has no native pause, so resuming repeats the current section. Highlighting follows utterance-start callbacks; with reduced animation use manual steps. Speech stops or pauses on navigation, backgrounding or audio-focus loss. Pronunciation, voice downloads, offline behavior, and any network processing depend on the installed engine. Optional audio files remain separate, and the bundled human-recording manifest is empty.

## Tests and release limitations

See [`TESTING.md`](TESTING.md) for the reproducible device/emulator and Indonesian-voice checklist. CI runs JVM unit tests, builds a debug APK and checks shared assets; those checks do **not** establish that Android ran on a device or that sound was heard. The current sandbox has no Android device/emulator or installed Indonesian voice. Test actual signup and cross-device synchronization with properly configured Supabase and test accounts; review RLS, access boundaries, XSS, retention, backups, privacy, and protection of minors before production. See `../supabase/README.md` and `../demo/README.md`.
