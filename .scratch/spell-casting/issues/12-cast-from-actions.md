# 12: Cast from the Actions tab

**Status:** done
**Landed:** merged; red-green at the ledger (real dice, castable offers, Wild Shape reason); one shared cast flow (guard test); browser run from Actions (cantrip free, slot spent, concentration, replace, Wild Shape); Android row and sheet opened at 320 and 393

Spec: `.scratch/spell-casting/spec.md`

## What to build

Spell rows on the Actions tab get a Cast button that opens the same sheet. The existing roll badges stay, spend nothing, and show the spell's dice where it has Rolls instead of "Cantrip scaling" or "Spell attack".

## Owns

- AC-18c: Cast on the Actions tab

## Acceptance Criteria

- [x] AC-18c: castable spells' rows have Cast with the same behaviour as on the Spells tab (cost, blocks, concentration, rolls); badges show real dice.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-18c | the Tactical Action Ledger and the Actions tab | Red-green ledger tests; scoped `layout:check` at all four widths; scoped `layout:android`; browser run. |

## Constraints

- One cast sheet and one cast flow shared by both tabs.
- The list of spells shown on the Actions tab does not change.

## Blocked by

10
