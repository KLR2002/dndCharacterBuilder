# 04: Cast spell attacks follow Condition Mode

**Status:** done
**Landed:** ae42b427; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

A Cast of a spell that makes an attack roll uses the attack Condition Mode and names the causes in the roll card's source, the same way the Actions tab's to-hit badges do. Holding Cast for the roll sheet overrides the Condition Mode as the badge sheet does. A spell that only asks for a saving throw rolls no d20 and is unaffected.

## Owns

- AC-9: Cast spell attacks use the attack Condition Mode

## Acceptance Criteria

- [x] AC-9: a Prone character casting Fire Bolt rolls the spell attack with disadvantage and the card's source ends "· Prone"; the hold sheet's explicit mode names no cause; a save-only spell has no d20.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-9 | `castSpellRolls` / the cast flow | Red-green unit test with a seeded random source: Prone Fire Bolt, an explicit mode, a save-only spell. |
| AC-9 | Spells tab cast card | Layout scenario of the cast card for a Prone caster, scoped `ONLY`; screenshot opened. |

## Constraints

- Uses the conditions module and the cause-naming helper from tickets 01 and 02; do not duplicate either.
- Out of scope: blocking Cast (ticket 09).

## Blocked by

01, 02
