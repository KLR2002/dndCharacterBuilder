# 07: Cast a class spell from the Spells tab

**Status:** done
**Landed:** merged; red-green at the cast rules and Spell Page; browser and Android screenshots opened (sheet, blocked row, row at 320 and 393); the 320 row-squeeze it caused was repaired and re-checked

Spec: `.scratch/spell-casting/spec.md`

## What to build

Castable class spell rows get a Cast button. A spell with more than one allowed slot level opens a sheet to choose one; otherwise Cast runs at once. It spends one spell slot or pact slot. Cantrips cost nothing. With nothing left, Cast is greyed out with the reason. No dice yet.

## Owns

- AC-4a: What a class spell can spend
- AC-5: Nothing left
- AC-7: Casting spends once
- AC-18a: Cast on class spells
- AC-19a: The cast sheet

## Acceptance Criteria

- [x] AC-4a: each level at or above the spell's level with a free spell or pact slot, lowest first as default; a cantrip costs nothing.
- [x] AC-5: Cast is blocked with one line, for example "No 3rd-level or higher slots".
- [x] AC-7: exactly one slot is spent; the existing ticks show it and can be unticked.
- [x] AC-18a: Cast is on prepared, known, always-prepared and cantrip rows, and not on unprepared, Ritual Book or Ki rows.
- [x] AC-19a: levels, the save DC if any and one Cast button; no sheet when there is nothing to choose; rows and sheet fit at 320, 393, 768 and 1280 and on Android.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-4a | the cast rules module | Red-green table-driven tests with `makeChar()`. |
| AC-5 | the cast rules module | Red-green test; browser check of the greyed button. |
| AC-7 | the cast rules module | Red-green test; mutation check on the Cast callback. |
| AC-18a | the Spell Page | Red-green Spell Page tests; scoped `layout:check`. |
| AC-19a | the sheet | Scoped `layout:check` at all four widths with screenshots opened; scoped `layout:android`. |

## Constraints

- Rules in a module under `src/rules/`, no React or storage; reuse the existing slot functions.
- A slot is a spell slot or a pact slot, whichever class the spell belongs to.
- Wild Shape, concentration, rolls and non-slot costs are later tickets; leave a clear seam for them.

## Blocked by

None
