# 07: Exhaustion halves max HP

**Status:** done
**Landed:** 07269f43; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

At Exhaustion 4 and above the hit point maximum is halved, rounded down, inside the one maximum the sheet reads, so every place showing it agrees, including a manual maximum override. When the stepper raises the level to 4 or more, current HP drops to the new maximum if above it and temp HP is kept; when the level falls, the maximum returns and current HP stays. A Long Rest from Exhaustion 4 lowers it to 3 and heals to the full maximum.

## Owns

- AC-12: Exhaustion halves the hit point maximum
- AC-13: Long Rest at Exhaustion 4

## Acceptance Criteria

- [x] AC-12: maximum 31, current HP 28, temp HP 5: setting Exhaustion to 4 reads maximum 15, current HP 15, temp HP 5; setting it to 3 restores maximum 31 with current HP still 15.
- [x] AC-13: at "Exhaustion 4" with maximum 31, a Long Rest gives Exhaustion 3 and current HP 31.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-12 | the Evaluated Character's maximum and the stepper's patch | Red-green unit tests with these numbers, including a maximum override. |
| AC-13 | `applyLongRest` | Red-green unit test. |
| AC-12 | Stats tab | Scenario at level 4 showing the halved maximum; scoped `ONLY`. Mutation check: delete the current-HP clamp in the patch and see a test fail. |

## Constraints

- Apply the halving in the one maximum computation (`maxHp` / `evaluateCharacter`), not in a component.
- Out of scope: beast form hit points.

## Blocked by

06
