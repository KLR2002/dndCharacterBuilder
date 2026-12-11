# Home rows list every class with its levels

**Status:** done
**Landed:** d001fb66, 4dc5ced9 on feat/home-class-levels
**Blocked by:** none

## What

A finished character's line under the name on Home reads `<Race> • <Class> <level> / <Class> <level> …`, every class in the character's class order, the same text the sheet header shows after its race. Today it shows only the first class's name (`Half-Orc • Paladin`).

When the line does not fit, it ends in an ellipsis (one line, tail truncation, as now).

## Decisions

- One formatter for both screens: a pure function in `src/rules/leveling.ts` (for example `classLevelsLabel(classes)`) that returns `"Fighter 5 / Wizard 3"`, or `""` for no classes. The sheet header (`src/app/character/[id].tsx` around line 129) and Home (`src/app/index.tsx`, `renderCharacterCard`, around line 335) both use it.
- Each caller keeps its own empty fallback: the sheet `"Lvl 1"`, Home `"Class Unset"`.
- The `Lvl N` badge beside the name stays. Drafts are unchanged (no sub-line). Search is unchanged.

## Acceptance

- [x] Unit test (in `checks/`): one class, several classes in stored order, no classes.
- [x] Layout check (in `scripts/layout-checks/`, Home scenario): a seeded multiclass character's Home line reads `<Race> • A x / B y`; at 320 the line stays on one line and does not overflow its row. Red before the change.
- [x] Sheet header text is unchanged.
