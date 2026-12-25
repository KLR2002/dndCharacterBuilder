# 08: Speed follows conditions

**Status:** done
**Landed:** 2f8e637c; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

Grappled, Restrained and Exhaustion 5 or 6 set every movement speed to 0 (walk, swim, climb, fly). Exhaustion 2, 3 and 4 halve every speed, rounded down. The speed detail names the cause. A beast in Wild Shape follows the same rules for the speeds the sheet shows.

## Owns

- AC-14: Speed
- AC-15: Wild Shape speed

## Acceptance Criteria

- [x] AC-14: walk 30 and swim 30 read 0 ft when Grappled, Restrained or at Exhaustion 5, each detail naming the cause; at Exhaustion 2 or 3 both read 15 (25 ft reads 12) with "Exhaustion 2" or "Exhaustion 3" in the detail; Exhaustion 6 changes nothing more than 5.
- [x] AC-15: a beast with walk 40 ft in Wild Shape reads 0 ft when Grappled and 20 ft at Exhaustion 2.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-14 | `characterSpeeds` | Red-green unit tests for Grappled, Restrained, Exhaustion 2, 3, 5 and 6 with walk 30, walk 25 and a swim speed; the detail entry. |
| AC-15 | the beast speed reading on the Wild Shape card | Red-green unit test under Grappled and Exhaustion 2. |
| AC-14 | Stats tab speed detail | Scenario of the speed detail with Grappled; scoped `ONLY`, screenshot opened. |

## Constraints

- Apply the effect inside `characterSpeeds` and the beast reading, not in a component.
- Out of scope: Frightened's movement limit.

## Blocked by

01
