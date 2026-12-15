# Spec: Character Export

**Status:** done (all nine tickets merged on feat/character-export; full layout suite, check:all and check:live green)

Decided with the user on 2026-12-15, in a grilling session. Base: `origin/master` at `463e64ea`.

## Problem

A player who uses the app on more than one device (Android phone, Android tablet, the web build) has no way to move characters between them. They do not want accounts or a central server. The outcome: one JSON file holding all their characters and folders, which they carry between devices however they like (Syncthing, Nextcloud, email, USB), and which another device imports either as a full replacement or as an addition to what it already holds, with one Undo.

## Decisions (verbatim)

Each "yes" accepted the recommendation under the question.

| Round and question | The user's words |
| --- | --- |
| Overall approach | "json file solution will be the best. User don't choose certain characters, just exports/imports all of them. As for import - it replaces current state of characters" |
| R2 Q1 folders travel too; Q2 settings, catalog and portraits stay out; Q4 older files upgraded, newer or invalid refused; Q5 missing books never block; Q6 Options section with system pickers; Q7 sharing out of scope | "1 - yes, 2 - yes, … 4 - yes, 5 - yes, 6 - yes, 7 - out of scope" |
| R2 Q3 protection against a bad import | "i changed my mind - user should have option if they want to replace characters or add them to current state. Export don't change." |
| R3 Q1 newer copy wins; Q2 folders merge by id, then by name and parent; Q3 Undo for both modes; Q4 one dialog with counts | "1 - yes, 2 - yes, 3 - yes, 4 - yes" |
| R4 Q1 Folder `updatedAt`; Q2 `collapsed` stays local; Q3 Undo stays until the next import; Q4 trust device clocks; Q5 names (Character Export, "Export & import") | "agree to all" |
| R5 Q1 an older copy in the file counts as unchanged; Q2 Add never deletes | "1 - yes, 2 - yes" |

Derived by the main session and accepted with `/to-tickets`: (1) an incoming character keeps this device's portrait link when the id already exists here, otherwise none; (2) deleting a folder sets `updatedAt` on the characters it moves; (3) a file with a repeated id, or a character without `id`, or a folder without `id` or `name`, is refused; (4) the missing-books list reuses the source reading of `checkActiveBooksIntegrity`.

## Acceptance Criteria

### AC-1: Export file contents
**Given** characters (finished and drafts), folders, and an `avatarUri` on one character
**When** the export is built
**Then** the JSON holds a format number, the export date, every character and every folder. Each `avatarUri` is null. It holds no settings, active books or catalog.

### AC-2: A bad file is refused before anything changes
**Given** text that is not JSON, has no format number, lacks a `characters` or `folders` array, has a character without a string `id`, a folder without `id` or `name`, or repeats an `id`
**When** it is parsed
**Then** it is refused with a reason and nothing is read into state.
**Given** a format number higher than this app knows
**When** it is parsed
**Then** it is refused with "Update the app to import this file".

### AC-3: Older files are upgraded
**Given** a file whose characters are in an older saved shape
**When** it is imported
**Then** they get the same upgrade as a character loaded from storage (`migrateCharacter`, `migrateSavedPicks`, this device's catalog and active books), before they are compared or stored.

### AC-4: Replace
**Given** a device with characters and folders, and a file with others
**When** Replace runs
**Then** the device holds exactly the file's characters and folders, every folder expanded. Settings, active books and catalog are unchanged.

### AC-5: Add, characters
**Given** a character id in both with different `updatedAt`
**When** Add runs
**Then** the later copy is kept; equal `updatedAt` counts as unchanged.
**Then** ids only in the file are added, ids only on the device are kept, and nothing is deleted.

### AC-6: Add, folders
**Given** a folder id in both
**When** Add runs
**Then** the later `updatedAt` decides name and parent (a folder without `updatedAt` uses `createdAt`).
**Given** two folders with different ids, the same name (ignoring case) and the same parent
**When** Add runs
**Then** they merge into the existing one, and the incoming folder's characters and subfolders move into it. No "Name (2)" folder appears.
**Then** each character sits in the folder its winning copy names, after id remapping; a folder that does not exist sends it to Uncategorized.

### AC-7: Local-only fields
**Given** Add, a folder or a character whose id exists on both sides
**When** the incoming copy wins
**Then** the folder keeps this device's `collapsed`, and the character keeps this device's `avatarUri`.
**Given** any new character from the file
**Then** its `avatarUri` is null.

### AC-8: Counts
**Given** a valid file and the device's state
**When** the import is planned
**Then** the plan reports the file's total characters and folders, and what Replace removes from this device; for Add it reports new, updated and unchanged counts for characters and for folders (an older copy in the file counts as unchanged). The counts come from the same plan that Add applies.

### AC-9: Backup slot
**Given** a backup saved with the import date
**When** another is saved
**Then** it overwrites the first.
**When** the backup is restored
**Then** characters and folders return to it, settings are untouched, and the slot is cleared.
**Given** an empty slot
**Then** the slot reports no backup.

### AC-10: Missing books
**Given** imported characters from a book the device's catalog does not admit
**When** the missing books are computed
**Then** the distinct book codes are returned; with none missing the list is empty.

### AC-11: Folder `updatedAt`
**Given** a folder renamed or moved, or a subfolder moved or renamed by a parent's deletion
**When** the edit is saved
**Then** its `updatedAt` is set. Collapsing does not change it.

### AC-12: Folder deletion moves characters
**Given** a folder deleted with characters in it
**When** they move to the parent
**Then** their `updatedAt` is set, as `moveCharacterToFolder` does.

### AC-13: Options section
**Given** Options
**When** it opens
**Then** it has an "Export & import" section with **Export** and **Import**, and **Undo import** only when a backup exists. Export is disabled with no characters and no folders. Undo import asks first, saying that changes made since the import on <date> will be lost. The section fits at 320, 393, 768 and 1280.

### AC-14: Android transport
**Given** Android
**When** Export is tapped
**Then** the system folder picker opens and `characters-YYYY-MM-DD.json` is written there. Import opens the system file picker.

### AC-15: Import flow
**Given** a valid file picked
**When** the dialog opens
**Then** it shows the plan's counts (AC-8) and **Replace**, **Add**, **Cancel**. Cancel changes nothing.
**When** Replace or Add is confirmed
**Then** the import runs, and one notice names the missing books (AC-10) when there are any.
**Given** a refused file (AC-2)
**Then** the reason is shown and nothing changed.

### AC-16: Web transport
**Given** the web build
**When** Export is clicked
**Then** the browser downloads `characters-YYYY-MM-DD.json`. Import opens the browser's file chooser.

## Architecture Constraints

- **Pure planner:** one module, `src/rules/characterExport.ts` (build, parse, plan). No React, no storage, no `Platform`.
- **Platform split:** the folder and file pickers live in a service behind `Platform.OS`. Shared code touches no DOM globals (`CODING_STANDARDS.md` section 6).
- **No new dependencies** (F-Droid). Android uses `expo-file-system`'s existing pickers.
- **Folder rules:** reuse `src/rules/folderTree.ts` (`folderParentId`, `isSiblingNameTaken`); no second nesting rule.
- **Persistence:** import applies through the provider's `changeCharacters` and `changeFolders`, so saves stay queued.
- **Backup:** its own storage key, never the `@dnd5e_backup_pre_v2` migration slot.
- **Format number:** starts at 1 and is bumped only for an incompatible Character change.
- **Untouched:** the SRD Baseline, `src/data/`, settings and the catalog.
- **UI copy:** essential mechanics only (`CODING_STANDARDS.md` section 8); derived rules stay in the glossary and tests.
- **Docs:** `GLOSSARY.md` gets Character Export, Replace and Add; `docs/adr/0027-...` records newer-copy-wins and Folder `updatedAt`.

## Verification Map

| Criterion | Seam | Oracle and evidence |
| --- | --- | --- |
| AC-1, 2, 4, 5, 6, 7, 8 | `src/rules/characterExport.ts` | Table-driven node tests in `checks/` with hand-built fixtures. `npm run check:all` |
| AC-3 | the import path in the provider/service | A test comparing an imported legacy-shaped character with `loadAll`'s result for the same input |
| AC-9 | `src/services/storage.ts` | `checks/storage.test.ts` style with `__setKvForTests` |
| AC-10 | the missing-books function beside `checkActiveBooksIntegrity` | Tests with a non-admitting compendium and `makeChar()` |
| AC-11, 12 | `src/rules/folderTree.ts` | Extend `checks/folderTree.test.ts` |
| AC-13, 15 | the Options screen | `npm run layout:check` with `ONLY` for the new scenarios at 320, 393, 768, 1280, screenshots opened; a browser run of the whole flow |
| AC-14 | the Android transport | By hand on the emulator through `androidMCP`; `npm run layout:android` for the section's look |
| AC-16 | the web transport | A file-name unit test; a browser run per `docs/agents/driving-the-app.md`: download, re-import |

## Out of Scope

Sharing with other people, choosing which characters to export, portraits, settings, the catalog, continuous automatic sync, a share sheet, iOS testing.

## Open Risks

- **Clock drift:** a wrong device clock can make the wrong copy win. Accepted; Undo import covers it.
- **Add after a deletion:** Add brings back a character deleted elsewhere. Accepted; Replace carries deletions.
