# 03: "Fails" save badges

**Status:** done
**Landed:** c5d8006b; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

While a character is Paralyzed, Petrified, Stunned or Unconscious, the Strength and Dexterity save badges on the Stats tab read "Fails" instead of the bonus. Tapping one logs an entry such as "Dexterity save · Stunned" that reads as a failure, with no dice rolled. A "Fails" badge has no long-press sheet and offers no advantage or disadvantage accessibility actions. The other four saves are unchanged.

The log entry shape: it keeps an empty Roll (no dice, total 0) and carries an `outcome` ("Fails") that the log row and the result card show in place of the dice and total. The dice animation skips an entry with no dice.

## Owns

- AC-8: "Fails" save badges

## Acceptance Criteria

- [x] AC-8: a Stunned character's Dexterity save badge reads "Fails"; a tap rolls no dice and the Roll Log gets "Dexterity save · Stunned" as a failure; long-press opens no sheet and no advantage or disadvantage actions are offered; the Constitution save badge rolls as usual.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-8 | the failure entry builder and `makeRollLogEntry` | Red-green unit test on the dice-less failure entry (source, outcome, empty roll). |
| AC-8 | Stats tab | New layout scenario with a Stunned character: "Fails" on Strength and Dexterity, the card after a tap, nothing opens on long-press; scoped `ONLY`, screenshots opened. Android scoped run of the same scenario. |

## Constraints

- Uses Automatic Failure from the conditions module (ticket 01) and the badge from ticket 02.
- Every existing Roll Log reader (log row, result card, dice overlay) must handle an entry whose roll has no dice; no other entry changes.
- Out of scope: Concentration Save (Constitution is never an Automatic Failure).

## Blocked by

02
