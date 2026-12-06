# 03: Folder menu and New subfolder

**Status:** done
**Landed:** 1164596e. check:all green; ONLY=folder layout check green at 320 and 1280; mutation checks (expand-parent line, taken-name disabled rule) red. Menu mounts only while open (a same-event open left it behind the dialog). Android pass deferred to the batch after ticket 09.
**Blocked by:** 02

Spec: `.scratch/nested-folders/spec.md`.

## What to build

A folder header's trash button becomes a "⋯" button that opens a menu. This ticket's menu offers New subfolder and Delete (the existing delete, unchanged); later tickets add Rename and Move to…. New subfolder opens the name dialog empty; confirming creates the subfolder inside that folder and expands the folder. The dialog is reusable: a ticket 04 rename reuses it.

## Owns

- AC-7: Folder menu
- AC-8: New subfolder

## Acceptance Criteria

- [x] AC-7 and AC-8 as written in the spec ("each entry works" means: New subfolder and Delete today; the menu is built so later entries slot in).
- [x] The confirm button is disabled for an empty or taken name, and the taken case shows exactly "A folder with this name is already here."
- [x] The "⋯" button is at least 44 dp; the header does not overflow at 320 px at any nesting level.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-7, AC-8 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: open the menu, create "Day 1" under a seeded folder, empty and taken names disable confirm; 320, 393, 768, 1280 px (`ONLY=folder`) |
| AC-8 on a phone | Android emulator | `npm run layout:android` with `ONLY` on the folder scenario; screenshots of the menu and the dialog opened and looked at (input clipping is native-only) |
| mutation | Home | delete the "expand the parent" line: the check fails; delete the disabled rule: the check fails |

## Constraints

- Dialogs use `src/components/ui/Modal.tsx`; the name input follows section 7 (no fixed height, the Android props) and has `hasUnsavedChanges` while it holds text.
- Copy: only the sentence quoted above. No help text.
- Keep `Delete folder …` reachable (its label may move into the menu; update the layout checks that tap it in the same ticket).
