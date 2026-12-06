# 10: Drag a character onto a folder

**Status:** done
**Landed:** 0759f7b0. check:all green; web drag check green at 320 and 1280, two mutation checks red. Android (main session, emulator-5554, 393 dp, E2E build): a 0.8 s hold plus moves picks Bo up, highlights the header under the pointer and the release moves Bo into Camp; a quick swipe scrolls the list and picks nothing up. Touch settings: Pan with activateAfterLongPress(400), scroll off while dragging; web minDistance(6).
**Blocked by:** 02

Spec: `.scratch/nested-folders/spec.md` (read "Open Risks" and "Architecture Constraints": no new native dependency).

## What to build

The first drag ticket and the riskiest: a character's Home entry can be picked up and dropped on a folder header to move it inside. On touch, a hold of about 400 ms picks it up and a quick swipe still scrolls the list; on web a mouse press-and-move picks it up (no hold). The picked-up entry follows the pointer and the header under it highlights; releasing elsewhere, or over the character's own folder, changes nothing. Only folder headers are targets here (Uncategorized and folders as drag sources come in ticket 11).

## Owns

- AC-22: Drag a character onto a folder (web)
- AC-23: Drag a character (Android)

## Acceptance Criteria

- [x] AC-22 and AC-23 as written in the spec.
- [x] The move dialog from the character's folder icon still works unchanged.
- [x] The hold-versus-scroll question is answered on the emulator before the rest is built: the report says what was tried and what works.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-22 | Home in the browser | extend `scripts/layout-checks/folders.mjs` with real Playwright mouse down, move, up on a seeded character; the character is in the folder afterwards and stays put on a refused release; `ONLY=folder` at 320 and 1280 |
| AC-23 | Android emulator | `npm run layout:android` with `ONLY` on the folder scenarios (`docs/agents/driving-the-android-emulator.md`): a held drag moves the character, a quick swipe scrolls; screenshots opened and looked at |
| mutation | Home | delete the move call on drop: the check fails; delete the highlight: the check fails |

## Constraints

- No new native dependency (F-Droid builds from source). `react-native-gesture-handler`, `react-native-reanimated` and `PanResponder` are available; pick one that works on web and Android. If `react-native-gesture-handler` is used, its root view must wrap the app and its web build must not break the existing screens.
- Dragging must not break the character entry's press-to-open or the row buttons.
- The drag logic lives in `src/components/home/` (a hook plus the pure hit-test), not in the page.
- No haptics, no help text. Dropping never reorders anything.
- The hit-test of "which header is under the pointer" is a pure function with a unit test.
