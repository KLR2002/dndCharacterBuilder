# 05: Delete moves contents up

**Status:** done
**Landed:** 48820a79. check:all green; ONLY=folder layout check green at 320; subfolder re-parenting and suffix mutations red. Design: folder change first (records the parent it used), then the character change after that save; between the two saves moved characters read as Uncategorized (advisory for the gate review). The browser check covers the nested destination only; the top-level 'Uncategorized' message is added to the browser check in ticket 09 once a top-level folder can be created in the UI.
**Blocked by:** 03

Spec: `.scratch/nested-folders/spec.md` (the " (2)" rule is in "Decisions").

## What to build

Deleting a folder moves everything in it up into its parent: its characters get the parent as their folder (none for a top-level folder), its subfolders get the parent as theirs. A moved subfolder whose name a sibling in the parent already has is renamed with " (2)" added (" (3)" and so on until free). Nothing is deleted with the folder. The confirmation names the destination.

## Owns

- AC-12: Delete a folder (provider)
- AC-13: Delete confirmation

## Acceptance Criteria

- [x] AC-12 and AC-13 as written in the spec.
- [x] Two moved subfolders that clash with each other or with existing ones all end up with distinct names in the parent.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-12 | provider | `checks/context.test.ts`, red first: the spec's example read back through storage, a top-level delete, a double clash (" (2)" then " (3)"), no character lost |
| AC-13 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: confirmation text for a nested and a top-level folder; after confirming, the contents show one level up; `ONLY=folder WIDTHS=320` |
| mutation | provider | delete the re-parenting of subfolders: a test fails; delete the suffix step: a test fails |

## Constraints

- The provider changes folders and characters in the same operation; a failed save of one must not leave subfolders pointing at a deleted parent in memory.
- The confirmation is the existing alert/dialog with the new sentence; no other copy.
