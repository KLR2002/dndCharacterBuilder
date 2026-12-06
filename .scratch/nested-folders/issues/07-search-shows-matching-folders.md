# 07: Search shows matching folders

**Status:** ready-for-agent
**Blocked by:** 02

Spec: `.scratch/nested-folders/spec.md`.

## What to build

While the search box holds text, Home shows only the folders that have a matching character somewhere inside (including through subfolders), expanded, without changing any saved collapsed state. Folders without a match are hidden (today they show "Folder is empty."). Clearing the search restores every folder and its saved state. Search keeps matching characters by name, race and class as it does today.

## Owns

- AC-16: Search tree
- AC-17: Search on Home

## Acceptance Criteria

- [ ] AC-16 and AC-17 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-16 | the pure tree module | `checks/folderTree.test.ts`, red first: the spec's example, an empty query, a query that matches nothing, a match three levels deep |
| AC-17 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: type a query, only matching folders show expanded, clear it, saved states return; `ONLY=folder WIDTHS=320` |
| mutation | tree module | make a folder with no match visible: a test fails |

## Constraints

- The visibility rule lives in `src/rules/folderTree.ts` (extend it), not in the page.
- Saved `collapsed` values are never written by search.
