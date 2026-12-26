# 05: Concentration Save follows Condition Mode

**Status:** done
**Landed:** 05a230c6; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

The Concentration Save prompt rolls its Constitution save with the Constitution save's Condition Mode. The Roll button shows the same arrow marker as a badge, and the card's source reads "Concentration Save · DC 10 · Exhaustion 3" (plus " · Concentration ends" on a failure, as today).

## Owns

- AC-10: Concentration Save prompt

## Acceptance Criteria

- [x] AC-10: a concentrating character at "Exhaustion 3" with the prompt open: the Roll button shows the down-arrow marker, Roll keeps the lower of two d20s, and the card's source reads "Concentration Save · DC 10 · Exhaustion 3".

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-10 | `rollConcentrationSave` / `concentrationSaveRollEntry` | Red-green unit test at Exhaustion 3, pass and fail. |
| AC-10 | the Concentration Save prompt | Extend the "Stats concentration save" scenario with the marker; scoped `ONLY`, screenshot opened; Android scoped run. |

## Constraints

- Uses the conditions module and the marker from tickets 01 and 02.
- Out of scope: any change to the DC rule.

## Blocked by

01, 02
