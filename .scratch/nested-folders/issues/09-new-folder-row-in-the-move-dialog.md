# 09: "New folder" row in the move dialog

**Status:** done
**Landed:** a8727169. check:all green; ONLY=folder layout check green at 320; move-after-create, move-dialog-close and name-dialog-close mutations red. No unit seam (page wiring over tested provider calls). Edge: if createFolder succeeds and the move rejects, the empty folder stays. Android pass deferred to the end (one build covers tickets 03, 08, 09, 11, 12).
**Blocked by:** 08

Spec: `.scratch/nested-folders/spec.md`.

## What to build

The move dialog gets a "New folder" row (for a character and for a folder). Tapping it asks for a name with the shared name dialog; confirming creates the folder in Uncategorized, moves the item into it and closes the move dialog. A name an Uncategorized folder already has is refused with the same line as the other name dialogs.

## Owns

- AC-21: New folder row

## Acceptance Criteria

- [x] AC-21 as written in the spec, for a character and for a folder (a folder moved this way sits inside the new folder with its contents).

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-21 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: create-and-move for a character and for a folder, a clashing name refused; `ONLY=folder WIDTHS=320` |
| AC-21 on a phone | Android emulator | screenshot of the name dialog opened from the move dialog, opened and looked at |
| mutation | Home | delete the move-after-create call: the check fails; delete the close call: the check fails |

## Constraints

- No new dialog: reuse the name dialog. Copy: the row says "New folder"; no other new text.
