# Android and Indonesian voice test plan

## What has and has not been tested

The repository CI runs `:app:testDebugUnitTest` and `:app:assembleDebug` and inspects the bundled catalogue/audio assets. It also runs `:app:connectedDebugAndroidTest` on an emulator configured at 320 dp width and 1.3× font scale, including a short landscape case. Web tests simulate TTS callbacks and network failures; a live database RLS check uses rolled-back synthetic users. **Passing these checks is not a physical-device, audible-voice, or real signup test.** No Android device/emulator or Indonesian TTS voice is available in the current sandbox. Record device model, OS version, TTS engine/version, Indonesian voice, connection mode, build commit, date and results when the following checks are actually performed.

## Build and install

1. Install JDK 17, Android SDK 35 and Gradle 8.9, or open the project in Android Studio. Set `sdk.dir` in `local.properties`.
2. In `android/`, run `gradle :app:testDebugUnitTest :app:assembleDebug --no-daemon`. Alternatively, download the `cerdasku-android-debug` artifact from a successful GitHub Actions run (retained for seven days). This is a debug build, not a signed release.
3. Start an Android emulator or attach a device with debugging enabled. Confirm `adb devices` lists it as `device`, then install `adb install -r app/build/outputs/apk/debug/app-debug.apk` (or the extracted artifact path). With a single device attached, run `gradle :app:connectedDebugAndroidTest --no-daemon` for the automated navigation UI tests; one test changes orientation.
4. Before signup tests, configure a real HTTPS site URL, permitted redirects, and SMTP for the Supabase project. Use two separate test accounts and test data only. Never put passwords/tokens in shell history, logs, screenshots or bug reports.

## Checklist

| Area | Steps and expected result |
|---|---|
| Navigation/layout | Check the owl launcher icon on multiple launcher masks and densities, then try 320 dp and a larger phone, rotation, large font and TalkBack. Tap **Lainnya**, scroll if needed and open all six items: PTN / SNBT, OSN, Trik, Baca, Progres and Akun. Back/outside/close dismiss the menu; Back from a destination returns to the preceding screen, and the current item is indicated. In Baca, open **Uji pemahaman**, answer and return. Open banks, filters, a material and a two-column comparison. No clipped controls; accessible names and selected filters are clear. |
| Guest | Answer a short question and a bank question. Counts and XP reflect actual attempts; no data is uploaded before login. Kill/reopen: guest session is not promised to persist. |
| Account separation | Answer as guest, then log into A; the guest's selected/checked answers must not appear as A's. Answer as A, sync, log out, and log into B. B must not see A's selections, cache or events; guest history is not imported automatically. |
| Explicit import | After initial sync, import guest data once, confirm it remains in the guest session and appears once in A. Repeat login/retry and verify no duplication; imported Android guest counts have no invented dates. |
| Offline/retry | While signed in, disable network, answer twice, confirm pending status; restore network and/or press sync. Re-login A and verify both events appear exactly once. Sign out while offline and note server revocation may not have succeeded. |
| Cross-device | Sign into A on web and Android, answer independently while offline, then sync both twice. Verify totals merge, XP is once per question, and web review dates follow recorded device dates. Test different clocks/time zones and document differences. |
| Nara and local memory | Open Nara from the top bar and home, send an explicit preference, select another format, and explain an active question. Restart and verify local history; switch guest/A/B and confirm no other profile is displayed. Delete the current memory, restart, and verify deletion without clearing practice. Test blocked/full storage if possible; old data may remain. AI generative mode is not available on Android. |
| Nara voice | With two Indonesian voices installed, choose each voice, preview, toggle automatic speech, and stop/navigate/background during playback. Verify the missing-voice message and manually listen for pronunciation; some engines may use network. |
| TTS available | Install/enable an Indonesian voice in Android TTS settings. Open a detailed linear, quadratic or OSN material and tap Dengarkan. **Listen** for Indonesian pronunciation, formula clarity, answer and conditions; check start/pause/resume/stop and manual step highlights. |
| TTS unavailable | Disable/remove Indonesian voice or use an engine without it. A clear status is shown, no unrelated language is presented as Indonesian, and text remains readable. Install a voice and retry. |
| Lifecycle/audio | During playback, navigate, background/foreground, rotate and start other media. Check no overlapping speech; Android resume repeats the current segment. Test with animations disabled and headphones/speaker. |
| Local deletion | With separate guest/A/B test data and pending offline work, cancel then confirm **Keluar & hapus data lokal** for A. A's progress cache and local Nara memory should be gone; guest, B, and server data should remain. Relogin to A: already-synced cloud progress can return. Simulate deletion failure and verify a warning. |
| Safety | Confirm password is not retained in preferences or logs; account tokens are memory-only. Note device-side progress is modifiable and must not be treated as a grade. |

For each finding include exact steps and expected/actual behavior; never claim a pass for unperformed audible or device tests. Teacher review of all educational content is separate from software testing.
