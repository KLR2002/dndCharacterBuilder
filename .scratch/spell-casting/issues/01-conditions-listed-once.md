# 01: Conditions are listed once

**Status:** done
**Landed:** 5f59ef0f, red-green at scraper and listing, check:all 330 pass and check:live 143 pass in the ticket worktree; the 2024 source list is defined in both places

Spec: `.scratch/spell-casting/spec.md`

## What to build

After an in-app catalog sync every condition shows twice, because the mirror holds the 2014 and the 2024 records. The condition scraper keeps only the 2014 records, and the condition listing shows each name once so an already synced catalog is clean too.

## Owns

- AC-3: Conditions once

## Acceptance Criteria

- [x] AC-3: the scraper drops 2024 records, including 2024-only ones such as Bloodied; a catalog holding both copies lists each name once, as the 2014 record.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-3 | the condition scraper and the Compendium's condition listing | Red-green scraper test on invented raw records and a Compendium test with both copies. `npm run check:live`. |

## Constraints

- No catalog format change in this ticket.
- A 2024 record is one whose source code is a 2024 book (XPHB, XDMG, XMM).

## Blocked by

None
