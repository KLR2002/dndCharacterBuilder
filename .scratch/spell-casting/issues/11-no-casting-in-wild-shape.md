# 11: No casting in Wild Shape

**Status:** done
**Landed:** merged; red-green at the cast rules and Spell Page, check:all via the commit hook; a feat or race always-prepared spell shown on the druid page counts as a druid spell at level 18; the greyed row is checked on screen in the final pass

Spec: `.scratch/spell-casting/spec.md`

## What to build

While a Wild Shape is active every Cast is greyed out with "Can't cast in Wild Shape", except a level 18 or higher druid's druid spells (Beast Spells).

## Owns

- AC-6: Wild Shape

## Acceptance Criteria

- [x] AC-6: blocked for every spell, including cantrips and every other source; not blocked for druid spells of a druid of level 18 or higher.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-6 | the cast rules module | Red-green table-driven tests; browser check. |

## Constraints

- Beast Spells is an SRD rule and lives in a named module.
- Concentration already held is untouched.

## Blocked by

07
