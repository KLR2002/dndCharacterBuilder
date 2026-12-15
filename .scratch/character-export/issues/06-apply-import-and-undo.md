# 06: Import and Undo work in the app

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

The app-level path that runs an import and its Undo, with no screen yet. Given a file's text and a mode, it: parses the file (ticket 02, a refusal stops here with nothing changed); upgrades the incoming characters the way a load does (`migrateCharacter` then `migrateSavedPicks`, this device's catalog and active books); plans the import (ticket 03); saves the backup (ticket 04) before any change; applies the planned characters and folders through the provider's `changeCharacters` and `changeFolders`; and returns the missing books (ticket 05) for the imported characters. A second function restores the backup through the provider so the screen state follows. The provider exposes both, plus the backup's import date (or none) so a screen can offer Undo.

## Owns

- AC-3: Older files are upgraded

## Acceptance Criteria

- [x] AC-3: an imported legacy-shaped character equals what `loadAll` plus the load-time upgrade gives for the same input.
- [x] The backup is saved before the first change, a refused file changes nothing, and Undo restores characters and folders and clears the backup (wiring that AC-3's path depends on; verified below).

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-3 | the import service function | Red-green test comparing an imported legacy-shaped character with the load path's result. Mutation check: delete the `migrateCharacter` call, then the `migrateSavedPicks` call, and each makes the test fail. |
| wiring | same | Tests with `__setKvForTests`: a refused file leaves storage unchanged; delete the backup-before-change call and a test fails; delete the clear after restore and a test fails. |

## Constraints

- Put the orchestration in a service module with injected dependencies (storage, catalog, clock) so it is testable without React; the provider is a thin caller.
- Saves stay queued through the provider's existing persisted collections.
- Settings, active books and the catalog are never written.
- No screen in this ticket.

## Blocked by

02, 03, 04, 05
