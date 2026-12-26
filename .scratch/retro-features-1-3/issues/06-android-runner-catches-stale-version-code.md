# 06: The Android runner names a stale generated project before building

**What to build:** `npm run layout:android` failed with `INSTALL_FAILED_VERSION_DOWNGRADE` because the gitignored `android/` project had been generated from an older `app.json` (versionCode 20101) than the app on the emulator (20501). The fix was `npx expo prebuild --platform android --no-install` by hand. Before it builds, the runner compares `expo.android.versionCode` in `app.json` with `versionCode` in `android/app/build.gradle`; when they differ it exits non-zero before any Gradle or adb call, with a message that names both values and the prebuild command.

**Blocked by:** 02 (both touch `scripts/lib/android-runner.mjs` and `checks/androidRunner.test.ts`)

**Status:** ready-for-agent

- [ ] Red first: a runner test with mismatched versionCodes fails before the change.
- [ ] Matching versionCodes build as before; `--no-build` runs skip the comparison or keep working (decide and say which in the report).
- [ ] The message names both versionCodes and `npx expo prebuild --platform android --no-install`.
- [ ] `docs/agents/driving-the-android-emulator.md` mentions the check where it describes the generated project, in one sentence.

## Constraints

- Follow `docs/agents/subagent-tiering.md`, section "Implementer Rules".
- No real Android runs: the runner tests fake adb and Gradle.
