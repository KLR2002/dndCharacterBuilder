# 06: Remember collapsed folders

**Status:** done
**Landed:** 16534e29. check:all green; ONLY=folder layout check green at 320; toggle-call and save mutations red. The storage round-trip test is a characterization (no red witness). Also adds the browser check for the top-level delete message (Uncategorized) that ticket 05 lacked.
**Blocked by:** 02

Spec: `.scratch/nested-folders/spec.md`.

## What to build

A folder's collapsed state is saved with the folder. The provider gains `setFolderCollapsed(id, collapsed)`; Home's accordion toggle calls it instead of keeping a local map, so a reload (or app restart) brings back what the player collapsed.

## Owns

- AC-14: Collapsed state (provider)
- AC-15: Collapsed state on Home

## Acceptance Criteria

- [x] AC-14 and AC-15 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-14 | provider | `checks/context.test.ts` and `checks/storage.test.ts`, red first: collapse, reload the data, reads collapsed; expand reads expanded; read back through storage |
| AC-15 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: collapse a folder, reload the page, still collapsed; expand, reload, still expanded; `ONLY=folder WIDTHS=320` |
| mutation | Home | delete the call to `setFolderCollapsed` from the toggle: the check fails |

## Constraints

- The local `collapsedFolders` state on the page is removed, not kept beside the saved one.
- A character-less change: saving collapse must not touch any character record or `updatedAt`.
