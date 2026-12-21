# 08: Cast rolls the spell's dice

**Status:** done
**Landed:** merged; red-green at the roll plan and describe helpers; browser run for an attack, a save spell and a cantrip; Android sheet and dice card opened; the Advantage/Disadvantage hold on the Cast button was checked by tests and on the web, not on a device

Spec: `.scratch/spell-casting/spec.md`

## What to build

Cast makes the spell's Rolls: attack with damage, damage with the save DC, or healing. Upcasting and cantrip scaling grow the dice and the spellcasting modifier is added where the data says so.

## Owns

- AC-8: Rolled dice
- AC-9: Attacks, saves and healing
- AC-10: A catalog without Rolls
- AC-19b: Seeing and steering the Rolls

## Acceptance Criteria

- [x] AC-8: each set of dice is its own Roll in the Roll Log, upcast to the chosen level, scaled by character level for a cantrip, with the owner's modifier where marked; extra darts, rays or targets add no Roll.
- [x] AC-9: an attack rolls with its damage in the chosen mode and a natural 20 doubles the damage dice; a save spell shows DC and ability (in the Roll's label when no sheet opened); healing and temporary HP are rolled and no HP changes.
- [x] AC-10: a synced format 18 catalog still spends the cost and rolls only the spell attack; the out-of-date notice shows.
- [x] AC-19b: the sheet shows what will be rolled at the chosen level; holding Cast, in the sheet or on the row, offers Advantage or Disadvantage for an attack.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-8 | the cast rules module | Red-green table-driven tests with a fixed random source. |
| AC-9 | the cast rules module | Red-green tests. |
| AC-10 | the cast rules module | Red-green test with a spell record lacking Rolls. |
| AC-19b | the sheet | Scoped `layout:check`; browser run; scoped `layout:android`. |

## Constraints

- Rolls go through `dice.ts` and the `rollAndPublish` seam.
- Eldritch Blast keeps its Agonizing Blast handling.

## Blocked by

03, 07
