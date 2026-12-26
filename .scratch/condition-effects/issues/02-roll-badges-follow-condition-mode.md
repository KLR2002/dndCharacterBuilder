# 02: Roll badges follow Condition Mode

**Status:** done
**Landed:** 6eafd9f5; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

Every d20 roll badge (the Stats tab's ability checks, skills, initiative and saves, and the Actions tab's unarmed, weapon, off-hand and spell-attack to-hit badges) rolls with the character's Condition Mode when tapped, and the roll card's source lists the causes ("Strength check · Poisoned, Exhaustion 1"). The long-press sheet's Disadvantage, Roll and Advantage buttons roll exactly what they say, with no cause. A badge whose tap has a Condition Mode shows a small arrow marker (down for disadvantage, up for advantage) and its accessibility label says "disadvantage" or "advantage"; no marker when the modes cancel. Damage badges are unaffected.

## Owns

- AC-5: A tap rolls with the Condition Mode and names the causes
- AC-6: The roll sheet overrides the Condition Mode
- AC-7: The badge marker

## Acceptance Criteria

- [x] AC-5: with Poisoned and "Exhaustion 1", tapping the Strength check badge keeps the lower of two d20s and the card's source reads "Strength check · Poisoned, Exhaustion 1"; the same holds for skills, initiative, saves (by the ability's row in the table) and every to-hit badge.
- [x] AC-6: long-press then Roll rolls a single d20 with source "Strength check" and no cause; Disadvantage and Advantage in the sheet roll exactly that mode with no cause. The badge's accessibility actions "Roll with advantage" and "Roll with disadvantage" do likewise.
- [x] AC-7: with Poisoned every ability check, skill and initiative badge shows a down-arrow marker and "disadvantage" in its accessibility label, save badges show none; with Invisible the Actions tab's to-hit badges show an up-arrow ("advantage"); with Invisible and Poisoned they show none.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-5, AC-6 | `pressRollBadge` in `actionRolls.ts` with a seeded random source | Red-green unit tests: two d20s kept low, the source with causes; an explicit sheet mode names none. |
| AC-5, AC-7 | Stats and Actions tabs | New layout scenarios (Poisoned Stats tab, Invisible Actions tab, Invisible plus Poisoned) with expected marker labels; run scoped with `ONLY`. Open the screenshots. `npm run layout:android` scoped to them: the marker is new drawing. |
| Wiring | the callers' `conditionMode` props | Mutation check: delete the prop at one Stats and one Actions caller and see a test or scenario fail. |

## Constraints

- `RollBadge` stays the one roll badge and `rollAndPublish` the one roll seam; callers ask the conditions module (ticket 01) and pass the result in. `RollModeSheet` itself is unchanged.
- The marker is an arrow with no explanatory text (UI copy: essential mechanics only).
- Wide screens are a target: check 320, 393, 768 and 1280.
- Keep the badge's 48dp touch target.
- Out of scope: "Fails" badges (ticket 03), Cast (04), Concentration Save (05).

## Blocked by

01
