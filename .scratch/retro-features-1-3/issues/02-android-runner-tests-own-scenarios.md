# 02: The Android runner tests stop depending on the real scenario list

**What to build:** `checks/androidRunner.test.ts` drives `runAndroid` (`scripts/lib/android-runner.mjs`), which takes its scenarios from the real `buildScreens` in `scripts/lib/scenarios.mjs` (imported at `android-runner.mjs:10`, used at about lines 531 and 553). ONLY terms match by case-insensitive substring (`android-runner.mjs:150`). Several tests select with terms such as `"Stats"`, `"Actions"` and `"Rest modal"` and pin how many scenarios run or in what order (for example around test lines 985, 1028, 1090 and 1152). So a new scenario whose name contains one of those words breaks tests that are not about it: this happened three times in one feature ("Stats …", "Stunned cast blocked actions", "Exhaustion rest modal").

Give `runAndroid` an injectable scenario source (a `buildScreens`-shaped dependency on the deps object it already takes, defaulting to the real one) and have every test whose result depends on which or how many scenarios match pass a small fixed scenario list defined in the test file. Tests that are about the real list (for example `--integrated` switching lists, or an unmatched ONLY term listing names) may keep the real one if they do not pin counts that a new scenario could change.

**Blocked by:** None (can start immediately)

**Status:** done

**Landed:** chore/retro-features-1-3 (merge of t3/retro-02-runner-tests-own-their). A probe scenario named with "stats", "actions" and "rest modal" failed 4 of 117 runner tests before and none after. Tests about the real list (--list, --integrated) keep it.

- [x] Red first: temporarily add a scenario named `"Zz stats actions rest modal probe"` to `buildScreens` (SRD and integrated lists) and record which `androidRunner` tests fail. Paste that output in the report, then remove the probe.
- [x] With the change, the same probe scenario added makes no `androidRunner` test fail. Paste that run, then remove the probe again.
- [x] The runner's behaviour for real runs is unchanged: without the injected dependency it uses `buildScreens` as before.
- [x] `node --experimental-strip-types --test checks/androidRunner.test.ts checks/scenariosModule.test.ts` and `npm run check:all` pass.

## Constraints

- Follow `docs/agents/subagent-tiering.md`, section "Implementer Rules".
- No layout or Android runs: the runner tests fake adb and Gradle.
- Do not rename existing scenarios.
