# 03: Lore tables drawn as tables

**Status:** done
**Landed:** f1127976, AC-14 verified at 320, 393, 768, 1280: columns aligned, table fits the card; unit tests and mutations red. AC-15 verified on the emulator at 393 and 320 dp; at font scale 1.3 on 320 dp the table scrolls sideways with columns aligned and no word split.
**Blocked by:** 02

Spec: `.scratch/journal-polish/spec.md`.

## What to build

Lore section bodies are drawn by the shared description component, so a table in a race's lore (the Dragonborn's Draconic Ancestry) is a real table with a header row and columns lined up, and bold and sub-headings are drawn instead of their markers.

## Owns

- AC-14: Lore tables are drawn as tables
- AC-15: Lore tables on Android

## Acceptance Criteria

- [x] AC-14 and AC-15 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-14 | Web app | layout check on a Dragonborn's Journal tab at 320, 393, 768, 1280: every row's column left edges equal the header's, no "\|", "---" or "**" text, the page does not scroll sideways; screenshots opened |
| AC-15 | Android app | after all merges: screenshot of the same section opened and looked at |
| dialogs | Web app | one dialog with a table, screenshot before and after |
| mutation | tab and component | draw the body as plain text again: the check fails; remove the column-width rule: the check fails |

## Constraints

- No second table renderer: fix `src/components/ui/FormattedDescription.tsx`.
- Lore body text keeps the card's current size and colour.
- Layout rules: `CODING_STANDARDS.md` section 7.
