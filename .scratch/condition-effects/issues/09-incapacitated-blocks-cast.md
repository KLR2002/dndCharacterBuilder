# 09: Incapacitated blocks Cast

**Status:** done
**Landed:** cf600f29; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

While a character has Incapacitated, Paralyzed, Petrified, Stunned or Unconscious, every Cast on the Spells tab and the Actions tab is blocked with a reason naming the condition ("Stunned"), including cantrips, Mystic Arcanum and Innate Magic. The reason wins over Wild Shape's. Roll badges stay rollable.

## Owns

- AC-16: Incapacitated blocks Cast on the Spells tab
- AC-17: Incapacitated blocks Cast on the Actions tab

## Acceptance Criteria

- [x] AC-16: a Stunned character with free slots sees every Spells-tab Cast blocked with "Stunned"; with Wild Shape and Stunned together the reason is "Stunned".
- [x] AC-17: on the Actions tab every spell row's Cast is blocked with the same reason while its to-hit and damage badges still roll.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-16 | the spell page offers (`spellPage`) | Red-green unit tests: all offers blocked, Wild Shape plus Stunned. |
| AC-17 | the Tactical Action Ledger's `castable` | Red-green unit test: spell rows blocked, badges present. |
| AC-16, AC-17 | Spells and Actions tabs | New layout scenario of a Stunned caster on both tabs; scoped `ONLY`, screenshots opened. |

## Constraints

- Ask the conditions module (ticket 01) for the blocking condition; keep the blocked-offer shape the cast flow already uses.
- Out of scope: ending concentration (already done).

## Blocked by

01
