# 02: Character Export file: build and validate

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

A new pure module holds the file format. `buildCharacterExport(characters, folders, now)` returns the JSON-ready object: a format number (1), the export date, every character and every folder, with each character's `avatarUri` set to null; it carries no settings, active books or catalog. `parseCharacterExport(text)` reads a file's text and returns either the characters and folders, or a refusal with a reason. It refuses: text that is not JSON, a missing format number, a missing `characters` or `folders` array, a character without a string `id`, a folder without a string `id` or `name`, a repeated `id` among characters or among folders, and a format number higher than this app knows (reason: "Update the app to import this file"). Add the glossary term **Character Export** to `GLOSSARY.md`.

## Owns

- AC-1: Export file contents
- AC-2: A bad file is refused before anything changes

## Acceptance Criteria

- [x] AC-1: the built export holds the format number, the date, all characters (drafts too) and folders, with every `avatarUri` null, and no settings, books or catalog.
- [x] AC-2: each refusal case above returns a refusal with a reason; a valid file round-trips through build and parse to the same characters and folders (portraits null).

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-1 | `buildCharacterExport` | Red-green table-driven tests in `checks/`. Mutation check: remove the avatar clearing and a test fails. |
| AC-2 | `parseCharacterExport` | Red-green test per refusal case, plus the round trip. Mutation check: drop the duplicate-id check and a test fails. |

## Constraints

- Module `src/rules/characterExport.ts`: no React, no storage, no `Platform`.
- The glossary test (`checks/glossaryConsistency.test.ts`) must stay green.
- Interface copy and error reasons are short and plain (`CODING_STANDARDS.md` section 8). Use invented names in fixtures, no real rules prose.
- Planning of Replace and Add is ticket 03, not this one.

## Blocked by

None
