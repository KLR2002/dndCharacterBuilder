# 02: Folders can hold subfolders

**Status:** done
**Landed:** 9db4ce0a. check:all green; ONLY=folder layout check green at 320 and 1280; red evidence and two mutation checks reported. Wide grid (768+) keeps subfolders unindented. Full layout suite deferred to the gate (seed gained Trips, Day 1, Bo, Aria).
**Blocked by:** 01

Spec: `.scratch/nested-folders/spec.md` (read "Decisions", "Architecture Constraints" and the criteria below by ID).

## What to build

The data and display of nesting. `Folder` gains `parentId` and `collapsed`. A new pure module answers the tree questions (old data, sibling names, counts, indent level). The provider's `createFolder` takes an optional parent and refuses an empty or taken name. Home shows a folder's subfolders as accordions inside it, indented (capped at 3 levels), subfolders before characters, a collapsed folder's badge counting everything inside. A nested folder arrives in the seed, because nothing in the UI creates a subfolder yet (ticket 03 does).

## Owns

- AC-1: Old and broken folder data
- AC-2: Sibling names
- AC-3: Counts
- AC-4: Indent level
- AC-5: Create a folder (provider)
- AC-6: Nested display
- AC-9: Count badge on Home

## Acceptance Criteria

- [x] AC-1 to AC-4, AC-5, AC-6, AC-9 as written in the spec.
- [x] The seed gains nested folders (a folder holding a subfolder holding a character, plus a character directly in the folder); the existing "Camp" folder and its badge count stay.
- [x] The existing "New character draft folder" check still passes.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-1, 2, 3, 4 | the pure tree module | new `checks/folderTree.test.ts`, literal expected values, red first, including the negative cases (taken names, orphans) |
| AC-5 | provider | `checks/context.test.ts` cases, red first, incl. two concurrent creates of one name: one accepted, one rejected; the result read back through storage |
| AC-6, AC-9 | Home in the browser | a new check in `scripts/layout-checks/folders.mjs` at 320, 393, 768 and 1280 px (`ONLY=folder`), screenshots opened and looked at |
| mutation | provider | delete the sibling-name validation line: a test fails; delete the parent assignment: a test fails |

## Constraints

- Every tree question lives in one module, `src/rules/folderTree.ts`; Home and the provider call it, nothing reimplements it.
- `parentId` absent reads as `null`; no storage version bump (`migrateIfNeeded` keeps folder records verbatim); no migration.
- The provider validates inside its updater against the latest folders, not a render snapshot.
- Home's top level stays folders, then Uncategorized, then the wide-grid Drafts group. At 1280 px a subfolder is a full-width row above the card grid.
- No new copy. Layout rules: `CODING_STANDARDS.md` section 7.
