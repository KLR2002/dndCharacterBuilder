# 04: Import backup slot

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

Storage keeps one backup of the characters and folders from just before an import, with the date of that import, under its own key (not the `@dnd5e_backup_pre_v2` migration slot). Functions: save a backup (overwrites any earlier one), read it (or report that there is none), and restore it: characters and folders go back to the backup, settings are untouched, and the slot is cleared.

## Owns

- AC-9: Backup slot

## Acceptance Criteria

- [x] AC-9: a second save overwrites the first; restore returns characters and folders to the backup, leaves settings as they were, and clears the slot; an empty slot reports no backup.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-9 | `src/services/storage.ts` | Red-green tests in `checks/storage.test.ts` style with `__setKvForTests`. Mutation check: delete the clear after restore, and the overwrite, and each makes a test fail. |

## Constraints

- Go through the storage queue (`enqueue`) like the other writes, so a restore cannot interleave with a save.
- No UI, no provider wiring in this ticket.

## Blocked by

None
