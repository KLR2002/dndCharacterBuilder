# 06: Exhaustion stepper

**Status:** done
**Landed:** ec39b6e7; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

In the conditions picker the Exhaustion row gets a − level + stepper, from 1 to 6, instead of an on/off toggle; going below 1 removes it. The active-conditions badge reads "Exhaustion N" and its × removes Exhaustion at any level. A saved plain "Exhaustion" shows as level 1.

## Owns

- AC-11: Exhaustion stepper

## Acceptance Criteria

- [x] AC-11: from no Exhaustion, + twice then − twice reads level 1, level 2 (active, badge "Exhaustion 2"), then 1, then removes it (the row reads 0); − does nothing at 0 and + stops at 6; plain "Exhaustion" shows as level 1; the badge's × removes it at any level.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-11 | the conditions module's Exhaustion writer | Red-green unit test on the patch: +, −, cap at 6, plain form. |
| AC-11 | the conditions picker and badge | New layout scenario of the picker row and the badge at 320 and 1280, scoped `ONLY`, screenshots opened; Android scoped run. Mutation check: delete the stepper's + and − callbacks and see the scenario fail. |

## Constraints

- Exhaustion stays the saved string "Exhaustion N", which `applyLongRest` already lowers; no save-format change.
- Other conditions keep their toggle rows.
- Out of scope: hit points (ticket 07), speed (08).

## Blocked by

01
