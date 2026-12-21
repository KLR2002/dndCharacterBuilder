# 06: Damage asks for a Concentration Save

**Status:** done
**Landed:** merged; red-green at the save rules (DC table, temp HP, Wild Shape hit), mutation-checked roll, close and Keep; browser pass and Android prompt screenshot opened; the DC 12 case is covered by tests only; the held Advantage/Disadvantage sheet was seen on the web only

Spec: `.scratch/spell-casting/spec.md`

## What to build

When 2 or more damage is applied to a concentrating character, a prompt shows the DC and rolls a Constitution save. A failed save ends concentration, with Keep to restore it.

## Owns

- AC-14: Asking for a save
- AC-15: Making the save
- AC-19c: The save prompt fits

## Acceptance Criteria

- [x] AC-14: 2 or more damage through any HP control, even if temp HP absorbs it, shows DC max(10, floor(damage / 2)) from the whole hit, including a Wild Shape's damage plus leftover; 1 damage, healing, temp HP and setting HP do not; HP 0 ends concentration with no prompt.
- [x] AC-15: the roll uses the sheet's Constitution saving throw bonus, with Advantage or Disadvantage on hold; a total at or above the DC keeps concentration; a lower one ends it and offers Keep.
- [x] AC-19c: the prompt fits at 320, 393, 768 and 1280 and on Android.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-14 | the concentration rules module with `hitPointPatch` | Red-green table-driven tests. |
| AC-15 | the prompt | Tests with a fixed random source; a browser run; mutation check on each callback. |
| AC-19c | the prompt | Scoped `layout:check` at all four widths with screenshots opened; scoped `layout:android`. |

## Constraints

- The Roll goes into the Roll Log through the `rollAndPublish` seam.
- The prompt is usable while the HP dialog is open.
- Copy is essential mechanics only.

## Blocked by

05
