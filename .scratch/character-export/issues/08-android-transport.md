# 08: Android transport

**Status:** done
**Landed:** merged into feat/character-export. Emulator (Small_Phone): export wrote `/sdcard/Documents/characters-2026-12-15.json` (121 B, content matched); import returned the picked file text; both cancels harmless. A second export on the same day makes `characters-<date> (1).json` (the system picker never overwrites). Some folders (Download) are refused by the system picker.

Spec: `.scratch/character-export/spec.md`

## What to build

On Android, Export opens the system folder picker and writes `characters-YYYY-MM-DD.json` into the chosen folder; Import opens the system file picker and returns the chosen file's text. Both go through the same two service calls the web transport uses (save the export text, pick a file's text), using `expo-file-system`'s existing `Directory.pickDirectoryAsync` and `pickFileAsync`. A cancelled picker returns nothing and is not an error.

## Owns

- AC-14: Android transport

## Acceptance Criteria

- [x] AC-14: on the Android emulator, Export writes `characters-YYYY-MM-DD.json` into the folder picked, with the export's JSON; Import returns the text of the file picked; cancelling either picker does nothing.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-14 | the Android transport | By hand on the emulator through `androidMCP` (`docs/agents/driving-the-android-emulator.md`): export into a folder, confirm the file with `adb`, import it back. Screenshots opened and read. Report what was observed. |

## Constraints

- No new dependency and no Google Play Services (F-Droid).
- Native code stays out of shared modules; the platform split sits in the service.
- The file-name function comes from ticket 07's module; if 07 has not merged, the implementer reads it from the integration branch before starting.
- One emulator run at a time. Stop the emulator and adb server you started before reporting (`scripts/stop-dev.sh --android --since @<epoch>`).

## Blocked by

07
