# 05: Concentration ends on its own

**Status:** done
**Landed:** merged; red-green and mutation checks on the three wired places, check:all exit 0 on the ticket branch; no automated test covers the screens passing the patch on

Spec: `.scratch/spell-casting/spec.md`

## What to build

Concentration ends, with no prompt, when the character's HP reaches 0, when Incapacitated, Paralyzed, Petrified, Stunned or Unconscious is added, and on a Long Rest.

## Owns

- AC-16: Ending on its own

## Acceptance Criteria

- [x] AC-16: each of the triggers above ends it (HP 0 from damage or from setting HP to 0, through every HP control); a Short Rest, a beast form ending with the character above 0 HP, and damage to a form that leaves the character above 0 do not.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-16 | the concentration rules module with `hitPointPatch`, condition toggling and the rest rules | Red-green table-driven tests; mutation check: remove each wired call and a test fails. |

## Constraints

- One function that every HP control goes through; no control has its own copy of the rule.
- The incapacitating condition names are SRD rules and live in the concentration module.

## Blocked by

04
