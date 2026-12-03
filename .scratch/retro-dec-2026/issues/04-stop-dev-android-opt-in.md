# 04: stop-dev.sh stops Android tooling only when asked

**Status:** ready-for-agent

## What to build

`scripts/stop-dev.sh --since @<epoch> --port <n>` after a web-only task stopped an adb server and a Gradle daemon another session had started after `<epoch>`. The start-time filter cannot tell sessions apart. Make the Android tooling opt-in:

- By default the script stops only the process groups listening on the `--port` numbers given.
- With `--android` it also stops the emulators, the adb server and the Gradle and Kotlin daemons, with `--since` filtering as today.
- The usage text, the header comment, and `docs/agents/driving-the-android-emulator.md:42,47` say so (the Android doc's commands gain `--android`).
- What it prints as left running covers only the kinds it was asked to stop.

## Acceptance Criteria

- [ ] Without `--android`, no emulator, adb or Gradle/Kotlin daemon is signalled, whatever `--since` says.
- [ ] With `--android`, today's behaviour holds, `--since` included.
- [ ] `--port` handling is unchanged.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| Opt-in | `checks/stopDevSince.test.ts` (extend it, keep its fakes) | red-green: a fake adb/Gradle process started after `--since` survives a run without `--android` and is stopped with it |

`npm run check:all` passes.

## Constraints

- Never start or stop a real emulator, adb or Gradle in the test: use the existing test's fakes.

## Blocked by

None
