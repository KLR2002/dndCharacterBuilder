# 04: Rename a folder

**Status:** done
**Landed:** a19e6c5f. check:all green; ONLY=folder layout check green at 320 and 768; five renameFolder cases red then green; trim and clash mutations red. The FAILED screenshot the implementer saw was a stale file (trash icons, pre-menu UI) in a reused shots folder.
**Blocked by:** 03

Spec: `.scratch/nested-folders/spec.md`.

## What to build

The folder menu gains Rename. It opens the name dialog with the current name filled in. The provider gains `renameFolder(id, name)`, which trims and refuses an empty or sibling-taken name, ignoring case; a folder may be renamed to its own name in another case.

## Owns

- AC-10: Rename a folder (provider)
- AC-11: Rename dialog

## Acceptance Criteria

- [x] AC-10 and AC-11 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-10 | provider | `checks/context.test.ts`, red first: rename, a clash ("camp" against sibling "Camp") rejected with data unchanged, empty rejected, self-rename in another case accepted, subfolder and characters untouched; read back through storage |
| AC-11 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: the dialog opens filled in, confirm disabled for empty and taken names, a valid name changes the header; `ONLY=folder WIDTHS=320`, then 768 once |
| mutation | provider | delete the trim: a test fails; delete the clash check: a test fails |

## Constraints

- Reuse the name dialog from ticket 03; no second dialog.
- Rename touches only the name: ids, parent, collapsed state and contents are unchanged.
