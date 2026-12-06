# Android MVP — CerdasKu AI

Android Studio project using Kotlin and Jetpack Compose. The offline example catalogue is bundled from `../content/exam-bank.json`; its 627 questions and 153 short learning materials are original drafts requiring teacher review, not an official exam archive. The original CerdasKu interface uses its own illustration and chosen 3D owl logo, not Justinmind/TrackTV artwork or code. The owl appears in the top bar and in adaptive/round launcher resources; its actual launcher appearance still needs device testing.

## Run

Open `android/` in Android Studio with JDK 17 and Android SDK 35. The build defaults to the connected CerdasKu Supabase project and its **public publishable** key. An alternative project can be specified in untracked `android/local.properties`:

```properties
sdk.dir=/path/to/Android/Sdk
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Never put a secret or service-role key in an APK. Gradle rejects the common `sb_secret_` and legacy `service_role` key formats; this is not a substitute for a secret scan and RLS. The publishable key is deliberately public. Account requests require an HTTPS hosted Supabase project origin with one project label, reject URL userinfo/path/query, and do not follow redirects. Custom domains are not yet supported by this prototype.

## Navigation

Use **Lainnya** in the bottom bar to open **JELAJAHI CERDASKU**: **PTN / SNBT**, **OSN**, **Trik**, **Baca**, **Progres**, and **Akun**. The menu scrolls on short or landscape screens; tap the close button, outside the sheet, or Android Back to dismiss it. Back from a destination returns to the preceding screen. **Latihan** in the bottom bar opens the class catalogue; short practice is available from Beranda and Baca. Baca contains 50 searchable, categorized short readings and linked practice from the same draft catalogue as web. **Trik** offers a searchable strategy library; every strategy opens its exact lesson and practice. The optional Studio pilot feed and administration are web-only.

## Learning catalogue

**Baca**, **Kelas X–XII**, **PTN/SNBT**, and **OSN** share the web catalogue: 50 reading questions, 270 class questions, 157 PTN questions (64 for the seven SNBT 2026 subtests and 93 general-subject examples), and 150 OSN questions. There are 50 readings, three class mathematics lessons, 50 SNBT lessons, and 50 OSN lessons across nine fields. Each of the 123 newly written short lessons has one original linked question. Each lesson links concepts and a worked example to specific practice and a comparison of strategies. Cards can also pass the exact question to Nara or the trick screen.

The SNBT and OSN maps are partial summaries based on 2026 references; UMPTN is a separate historical map, not current SNBT or a past-paper archive. No practical, programming or long-answer OSN simulation is provided. All content and keys need educator review. External references require internet, and linking to them does not grant rights to reuse their contents. Nine English-reading examples keep the questions and options in English while comparison TTS uses authored Indonesian explanations and spoken answer translations; actual pronunciation must be tested on a device.

## Account, offline practice and privacy

**Progres → Akun** offers optional Supabase email signup and password login. Guest practice stays separate in the current Android session and is never uploaded automatically. Once initial account sync succeeds, a learner can explicitly import the guest summary once; that summary has no fabricated historical dates. An oversized guest import is rejected with a message without deleting the guest session; it is not partially imported. Account attempts are persisted as separate UUID events in app-private preferences and synchronized with the same RLS-protected Supabase table as web. Duplicate retries are ignored, and independent device events are combined rather than overwriting counts. First-correct XP is calculated from the combined example history.

The event includes user ID, question ID, correct/incorrect, local date and timestamp; it does **not** include the chosen option. A guest import contains counts/first-correct flags. App backup is disabled. Cache is separated by account and retained after logout so offline work can be retried after logging back into the same account. Tokens are in memory only (survive activity rotation via ViewModel, not process death); the learner must sign in again after the app is closed. Online attempts, network reconnection, or the manual button trigger sync. If local persistence fails, the UI warns that pending work exists only in memory. Logout targets only this session, not other devices; logging out offline can leave that server session unrevoked. On a shared device, **Keluar & hapus data lokal** explicitly clears the active account’s practice cache and local Nara memory after confirmation. Unsent progress may be lost; guest, other accounts, cloud and other devices are not deleted. A failure is reported; ordinary logout still retains the cache. The prototype does not yet provide self-service cloud-data deletion; an operator must delete the auth account/data, and a production release needs a user-facing deletion and retention policy.

The connected project currently uses `localhost` as its auth site URL and has no custom SMTP configured. Email delivery and confirmation redirects must be configured and tested before public signup works reliably; after following an existing confirmation link, return to the app and sign in. No real-account end-to-end signup has been verified in this sandbox.

The catalogue is assessed **on the device** and its synchronized event data, XP and accuracy are self-reported and modifiable. They are not official grades, not `profiles.xp`, and do not use the server-graded `submit_answer` RPC. The separate server-graded question/RPC interface in `SupabaseRest.kt` is not wired to these offline example screens. Do not use example progress for grading or selection. Android currently displays total counts/accuracy but not the web's daily chart or review schedule; web/Android dates come from their respective device clocks. The Android tutor is a local example, not connected generative AI; the separate web prototype has an optional configured AI backend. The admin dashboard remains a demo.

## Nara tutor

Tap Nara's owl image in the top bar or the home card. Android shows the same original AI-created Nara image as web, a local conversation, active-question context, four changeable explanation formats, recall prompts, links to three external videos, and a local progress summary. The reply logic is deliberately limited: it can explain selected authored questions but cannot solve arbitrary questions. The simple opt-out detector recognizes some explicit preference requests; it is not a diagnosis, fixed learning style, or model training. AI generative responses and multi-agent calls are currently web-only and require separate backend configuration.

Up to 80 messages, format and voice settings are stored in app-private `nara-memory-v1` preferences, separately for guest and each account ID, and are **not** synchronized with web or Supabase. They are not encrypted. Ordinary logout switches the displayed scope but does not erase the former account's device cache; use **Hapus percakapan & pilihan**, or the explicit account logout-and-clear option, on a shared device. The button does not delete practice progress or any data a separate provider may have retained. If a local write/deletion fails, the UI warns that changes are only in app memory and old data may remain. A new conversation removes messages while keeping preferences. Backup is disabled; clearing app data or uninstalling may remove this memory.

Voice is opt-in and uses the installed Android TTS engine; users can choose an available Indonesian voice, preview it, stop it, and refresh the list after installation. Some voices require network processing by the engine provider. Voice quality, Indonesian availability, math pronunciation and audio focus require physical testing; synthetic speech must not be described as recorded human narration.

## Two solutions and Indonesian speech

General and quick solutions remain side by side with authored links, conditions and direct Android `TextToSpeech`; no human recording is required. The detailed quadratic example and variants, 36 further examples across six concepts, three OSN materials, and the short quadratic sample contain written derivations and spoken wording. Other entries identify their shorter relationships as summaries. All content and narration still require teacher review.

An enabled Indonesian TTS engine and voice data are required. Missing engines/voices produce a visible fallback while text remains available. Playback is opt-in with pause/resume/stop. Android TTS has no native pause, so resuming repeats the current section. Highlighting follows utterance-start callbacks; with reduced animation use manual steps. Speech stops or pauses on navigation, backgrounding or audio-focus loss. Pronunciation, voice downloads, offline behavior, and any network processing depend on the installed engine. The extra-recording UI has been removed; the old internal human-recording manifest remains empty.

## Tests and release limitations

See [`TESTING.md`](TESTING.md) for the reproducible device/emulator and Indonesian-voice checklist. CI runs JVM unit tests, builds a debug APK, checks shared assets, and includes emulator UI tests for the explore menu; these checks do **not** establish physical-device behavior or that sound was heard. The current sandbox has no Android device/emulator or installed Indonesian voice. Test actual signup and cross-device synchronization with properly configured Supabase and test accounts; review RLS, access boundaries, XSS, retention, backups, privacy, and protection of minors before production. See `../supabase/README.md` and `../demo/README.md`.
