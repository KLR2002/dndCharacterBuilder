# Driving the app on the Android emulator

`npm run layout:android` runs the layout scenarios of `layout:check` (the shared list in `scripts/lib/scenarios.mjs`) on an Android emulator and saves one screenshot per scenario and width, named like the web ones (`<Scenario-name>-<width>.png`), so web and native shots of a scenario pair up. Run it for native-only changes (inputs, `Platform.OS` branches, Android-only styles, text clipping) and when a review asks for native evidence. It produces evidence for a reviewer and measures nothing: `expect` is not evaluated, and a run fails only when a scenario cannot reach its screen. The extra checks of `layout:check` (the HP modals and Wild Shape checks, `EXTRA_CHECKS` in `scripts/layout-check.mjs`) have no native form: they are not in the native scenario list and `ONLY=Alignment` exits 2. Layout rules are in `CODING_STANDARDS.md` section 7; driving the web build is in `docs/agents/driving-the-app.md`.

The runner's flags, environment variables and exit codes are documented in the header of `scripts/layout-android.mjs`; read them there. The two variables you set most are `ONLY` (comma-separated substrings of scenario names; a term that matches nothing exits 2 and lists the names) and `WIDTHS` (default 393,360,320,412 dp). A full SRD list at one width takes about 19 minutes and all four widths about 75, so scope the run with `ONLY`.

## Prerequisites

- The Android SDK at `~/Android/Sdk` (`ANDROID_HOME` overrides it); `adb` and `emulator` are not on `PATH`, the runner finds them itself.
- The AVD `Small_Phone`.
- A generated `android/` project (gitignored): `npx expo prebuild --platform android --no-install`, run once. The tracked config plugin `plugins/e2e-build.mjs` wires the E2E build into it. The first build takes about 6 minutes, later ones are incremental; `--no-build` installs the APK already built.

## What the runner does

- Boots `Small_Phone` headless and stops it at the end only when it started it; a running emulator is reused and never stopped. It refuses any device whose serial is not `emulator-*`, because a run clears app data and changes screen density.
- Sets each width through `wm density` and restores the original density at the end, also after a failure.
- Builds the E2E APK with Gradle `-Pe2e` and installs it. The screenshotted APK is not the shipped one: it is debuggable, and only it (`EXPO_PUBLIC_E2E=1`, set by the runner) reads a seed file `dnd5e_e2e_seed.json` from the app's private files folder on launch and deletes it. The seed is `buildSeed()` from the shared scenario module, the same shape as the web seed. A scenario may name another seed with `seed:` (a key of `SEED_VARIANTS` in `scripts/lib/scenarios.mjs`); the run writes one seed file per variant it uses (`<variant>-dnd5e_e2e_seed.json`, the default is `dnd5e_e2e_seed.json`), and `resetAndSeed` in `scripts/lib/android-runner.mjs` copies the file that matches the scenario into the app. Installing the E2E build replaces a normal install on the emulator (ADR 0020).
- Plays each scenario's tabs, open steps, modal title wait and scrolls from `uiautomator dump`s; a dump takes about 2 s and dominates the run time. Scenarios the native player cannot play (a step with no text, pattern or label to tap, today the New Character modal) are skipped and listed as web-only.
- A failed scenario saves `<name>-<width>-FAILED.png` of the stuck screen, the run continues and exits non-zero. A lost emulator is rebooted (up to twice per run) when the runner started it; on a reused one the run stops at that scenario with a message.
- Per-scenario isolation mirrors the web check: the first scenario of a width, every `fresh` one, and every scenario whose `seed` differs from the previous scenario's (none counts as the run's default) clear the app and re-seed (`reset+seed`), a `modal` one relaunches it, others jump by deep link or stay on the route; each scenario logs its mode.

## The dice check: `npm run android:roll`

`npm run android:roll -- [--mode throw|tumble|off] [--shots <dir>] [--record] <expression>...` rolls each expression through the dice tray on the running emulator and checks that the die labels match the result chips: label n against chip n, at most 20 labels for Throw and 10 for Tumble, none in Off. It needs exactly one emulator (serial `emulator-*`, state `device`) with `io.github.klr2002.cb5e` installed, a release or E2E build; it boots, builds and installs nothing, and exits 2 otherwise. A fresh install starts on the first-run screen, which the script does not get past: open the app once by hand first. `--mode` sets the Dice animation through the Options screen (deep link) and returns home by deep link; without it the current setting is kept. Each expression clears logcat, rolls, waits up to 40 s for the result card, takes a screenshot into `--shots` (a fresh folder under the temp dir when omitted, printed first), and counts `FATAL EXCEPTION` lines. Throw labels are drawn only while the dice fly, so the script takes them from the last dump before the card. `--record` also records each Roll with `screenrecord` (about 12 s). Exit: 0 every expression passes; 1 a label differs from its chip, a FATAL appears or a wait times out; 2 a refusal or a bad argument (`--help` prints the usage).

Emulator notes for this check: boot the Small_Phone AVD with `-memory 3072` (the default 2 GB guest ran short during the Throw animation and the device killed the `uiautomator` dump, exit 137). Never run two dumps at once.

## Gotchas

- Emulator renderer: boot with `-gpu angle_indirect -no-window`. The default software renderer segfaults on a cold boot, and `-gpu host` loses its GL context and kills the emulator after a few minutes; the runner uses `angle_indirect` itself.
- A shell with `LD_LIBRARY_PATH` set can break the emulator's Vulkan loader. The runner strips it for the emulator it starts; strip it yourself (`env -u LD_LIBRARY_PATH`) when you start one by hand.
- A run stops the adb server and leaves no Gradle daemon when it started them; a server or daemon that was already running is left alone.
- Ctrl-C or SIGTERM ends a run between adb calls, usually within a few seconds, and cleans up (density restored, an emulator the run started stopped, an adb server the run started stopped). A long adb call (install, up to 180 s) or the Gradle build holds the signal until it returns; Ctrl-C during the build ends Gradle too and the run exits 1 after cleaning up.
- Metro's transform cache is not keyed on `EXPO_PUBLIC_E2E`, so the runner builds with a separate cache per flag value. When you bundle by hand, clear the Metro cache when you switch the flag. Gradle's bundle step likewise has no input for the flag unless the plugin's wiring (`E2E_BUNDLE_INPUTS_MARKER` in `plugins/lib/e2e-build-transforms.mjs`) is in `app/build.gradle`, so a project generated before that wiring needs `npx expo prebuild --platform android --no-install` again.
- A swipe that starts within about 60 px of a side edge triggers Android's back gesture, and within about 80 px of the bottom the home gesture; the runner keeps its swipes 96 px clear of every edge.
- `uiautomator dump` lists nodes scrolled out of the viewport with inverted bounds (top below bottom): they are not on screen. Never run two dumps at the same time; they can crash the service.
- Screenshots are binary: take them on the device (`screencap -p <file>`) and `adb pull` them. Piping `adb exec-out screencap -p` through a text decoder corrupts the PNG.

## Manual steps for ad-hoc work

- Export the SDK tools: `export ANDROID_HOME=~/Android/Sdk ANDROID_SDK_ROOT=~/Android/Sdk PATH=$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH`.
- Start the emulator detached: `nohup env -u LD_LIBRARY_PATH emulator -avd Small_Phone -no-snapshot-save -no-audio -gpu angle_indirect -no-window > <log> 2>&1 &`. It is ready when `adb shell getprop sys.boot_completed` prints `1`; stop what you started with `scripts/stop-dev.sh --android` (see the last bullet).
- Install and launch: `adb install -r <apk>`, then `adb shell monkey -p io.github.klr2002.cb5e -c android.intent.category.LAUNCHER 1`.
- `adb shell pm clear io.github.klr2002.cb5e` resets the app to first run.
- `adb shell run-as io.github.klr2002.cb5e ls files` lists the app's private folder; it works only on the E2E (debuggable) APK.
- The `androidMCP` server, project-scoped in `~/.claude.json` (`uv --directory /home/krzysztof/mcp/Android-MCP run android-mcp-beta`), drives the UI by hand. Its first start can pass Claude Code's 30 s connect limit: run the command once in a terminal, then reconnect with `/mcp`.
- `scripts/stop-dev.sh --android --since @<epoch> [--port <n>]...` stops the emulators, the adb server, the Gradle and Kotlin daemons and the web server on each `--port` that started at or after `<epoch>`. Take `<epoch>` with `date +%s` before the first command of the task. Without `--since` it stops every one of them, the user's own (a local EAS build's) too. Without `--android` it stops only the web servers on the `--port` numbers given, and never an emulator, the adb server or a Gradle or Kotlin daemon. It lists what it left running, of the kinds it was asked to stop, and exits 1 when something started since is still running.
