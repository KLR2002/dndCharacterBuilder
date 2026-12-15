# 01: Folder `updatedAt` stays current

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

`Folder` gets an optional `updatedAt`. Renaming a folder, moving it, or having it moved or renamed by a parent's deletion sets it to the time of the edit; collapsing a folder does not. Deleting a folder also sets `updatedAt` on every character it moves to the parent, as moving one character into a folder already does. Folders saved before this have no `updatedAt`; readers use `createdAt` (a small helper `folderUpdatedAt(folder)` returns `updatedAt ?? createdAt`).

## Owns

- AC-11: Folder `updatedAt`
- AC-12: Folder deletion moves characters

## Acceptance Criteria

- [x] AC-11: rename, move, and the subfolder moves/renames a deletion makes each set `updatedAt`; collapse leaves it alone; a folder with no `updatedAt` reads as its `createdAt`.
- [x] AC-12: the characters a folder deletion moves get a new `updatedAt`; characters in other folders are untouched.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-11 | pure folder edits in `src/rules/folderTree.ts` (the provider calls them) | Red-green tests in `checks/folderTree.test.ts`. Mutation check: delete the `updatedAt` assignment in each edit and a test fails. |
| AC-12 | `moveCharactersOutOf` | Red-green test. Mutation check: delete the `updatedAt` assignment and a test fails. |

## Constraints

- Keep the provider's existing behaviour otherwise; the provider calls the pure functions, it keeps no timestamp logic of its own.
- No UI change, no export code in this ticket.

## Blocked by

None
