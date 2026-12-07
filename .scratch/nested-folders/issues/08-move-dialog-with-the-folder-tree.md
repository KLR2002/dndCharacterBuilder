# 08: Move dialog with the folder tree

**Status:** done
**Landed:** 43369745. check:all green; ONLY=folder layout check green at 320 and 1280; subtree and clash mutations red; glossary avoid term 'no folder' restored. moveTargets lists the spec example as five rows (Misc's own Trips is a legitimate free target). Android screenshot of the dialog is part of the batch after ticket 09.
**Blocked by:** 03

Spec: `.scratch/nested-folders/spec.md`.

## What to build

One move dialog for characters and folders, showing Uncategorized first and then the whole tree, indented and fully expanded whatever Home has collapsed. The item's current place is marked and not tappable. For a folder, its own subtree is absent and a target where a same-named sibling exists is greyed and not tappable. A character reaches it from its folder icon (as today); a folder from a new Move to… entry in the folder menu. The provider gains `moveFolder(id, parentId)`. The pure tree module gains the allowed-moves question that the dialog, the provider and later the drag all use.

## Owns

- AC-18: Allowed moves
- AC-19: Move a folder (provider)
- AC-20: Move dialog

## Acceptance Criteria

- [x] AC-18, AC-19, AC-20 as written in the spec.
- [x] The "Uncategorized (No Folder)" wording is gone; `GLOSSARY.md`'s Uncategorized entry gets "no folder" back in its `_Avoid_` line and `checks/glossaryConsistency.test.ts` passes.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-18 | the pure tree module | `checks/folderTree.test.ts`, red first: the spec's example, deep subtree exclusion, clash flag, character targets, current place marked |
| AC-19 | provider | `checks/context.test.ts`, red first: moves into a free place; into itself, into its subtree and into a clashing place rejected with data unchanged; to Uncategorized; read back through storage |
| AC-20 | Home in the browser | extend `scripts/layout-checks/folders.mjs` for a character and a folder; 320, 393, 768, 1280 px (`ONLY=folder`) |
| AC-20 on a phone | Android emulator | `npm run layout:android` with `ONLY` on the folder scenario; screenshot of the dialog opened and looked at |
| mutation | provider | delete the subtree rejection: a test fails; delete the clash rejection: a test fails |

## Constraints

- The allowed-moves rule exists once, in `src/rules/folderTree.ts`; the provider enforces it, the dialog only reflects it.
- Rows wrap and shrink (section 7); a deep tree indents at most 3 levels visually, like Home.
- The existing `Move … to folder` label on a character stays.
