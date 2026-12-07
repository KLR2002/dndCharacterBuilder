# 02: Clean race lore

**Status:** done
**Landed:** e54de74c, check:all and check:live green; race lore layout check green at 320, 393, 768, 1280, red on the old parser; trait-filter mutation red.
**Blocked by:** None

Spec: `.scratch/journal-polish/spec.md`.

## What to build

The Journal tab's Lore & Biology card shows each of the race's sections once, with no "#" boxes, no lost text and icons that match the titles. Section building and icon choice become a pure module.

## Owns

- AC-3: Lore has no stray "#"
- AC-4: Each lore section once
- AC-5: No lore text lost
- AC-6: Lore icons match the title
- AC-7: Lore card on screen

## Acceptance Criteria

- [x] AC-3 to AC-7 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-3, 4, 5, 6 | `src/rules/raceLore.ts` | unit tests red first; AC-3 over every race of the SRD Baseline and, in `npm run check:live`, of the live catalog |
| AC-7 | Web app | layout-check scenario on a Human's Journal tab: Age, Size, Languages present once, no "#", no "Overview" |
| mutation | module and tab | drop the "trait already headed" filter: a test fails; make the card use its old parser: the browser check fails |

## Constraints

- The module takes a race's description and traits and reads no catalog. The description is the primary text; a trait is appended only when the description has no section of that title.
- Deeper headings stay inside their section.
- No scraper or catalog data change. Subrace lore stays out.
