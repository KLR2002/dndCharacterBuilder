# 03: Import plan: Replace, Add and counts

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

`planImport(current, incoming, mode)` in the module from ticket 02 works out what an import does, without touching storage, and returns the resulting characters and folders plus the counts for the dialog.

- **Replace:** the result is exactly the file's characters and folders, every folder expanded; each incoming character keeps this device's `avatarUri` when the same id exists here, else null.
- **Add:** same character id: the later `updatedAt` wins (equal is unchanged), and the file's older copy counts as unchanged. Ids only in the file are added; ids only here are kept; nothing is deleted. Folders: same id, the later `folderUpdatedAt` decides name and parent; different id with the same name (ignoring case) and the same parent merge into the existing one, moving the incoming folder's characters and subfolders in; no "Name (2)" folder. Each character sits in the folder its winning copy names, after id remapping; a missing folder sends it to Uncategorized. The winning copy keeps this device's `collapsed` (folder) and `avatarUri` (character); a new character has `avatarUri` null.
- **Counts:** the file's total characters and folders and what Replace removes from this device; for Add, new / updated / unchanged for characters and for folders. The counts come from the same plan the result comes from.

Add the glossary terms **Replace** and **Add** to `GLOSSARY.md`, and write `docs/adr/0027-...` recording "newer copy wins, Folder `updatedAt`, Add never deletes, device clocks trusted".

## Owns

- AC-4: Replace
- AC-5: Add, characters
- AC-6: Add, folders
- AC-7: Local-only fields
- AC-8: Counts

## Acceptance Criteria

- [x] AC-4: Replace leaves exactly the file's characters and folders, folders expanded.
- [x] AC-5: newer wins, equal unchanged, file-only added, device-only kept.
- [x] AC-6: folder id merge by `folderUpdatedAt`; same name and parent merge; characters remapped; missing folder goes to Uncategorized.
- [x] AC-7: `collapsed` and `avatarUri` stay local when the incoming copy wins; new characters have `avatarUri` null.
- [x] AC-8: counts match what Add applies, for characters and folders.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-4 to AC-8 | `planImport` | Red-green table-driven tests with hand-built fixtures. Mutation checks: flip the `updatedAt` comparison; remove the name-and-parent merge; remove the `collapsed` carry-over; remove the `avatarUri` carry-over; each makes a test fail. |

## Constraints

- Reuse `folderParentId` and `isSiblingNameTaken` from `src/rules/folderTree.ts`; do not write a second nesting rule.
- Pure: no React, storage or `Platform`. Do not edit `src/data/`.
- The glossary test must stay green; the ADR follows the numbering and shape of the existing ones.

## Blocked by

01, 02
