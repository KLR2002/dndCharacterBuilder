# 03: Wild Shape, hit point modal, modal closing and draft folder checks

**Status:** done
**Landed:** 40e9afe1. Names unchanged (110 SRD, 135 integrated). Gate on 57da5043: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions" and "Verifying a move").

## What to build

- `scripts/layout-checks/wild-shape.mjs`: "Wild Shape Stats" and "Wild Shape Features", with `findWildShapeControls`, `checkWildShapeBox`, `checkWildShapeTempLine`, `findWildShapeCard` and the other helpers only they use.
- `scripts/layout-checks/modals.mjs`: "HP modals" and "Modal closing", with `findHpModal`, `findHpControls`, `backdropPoint`, `tapBackdrop` and the helpers only they use.
- `scripts/layout-checks/folders.mjs`: "New character draft folder", with `folderBadgeCount`.
- Helpers the SCREENS walk in the runner also uses (for example `findDialog`, `checkModalShape`, `closeModalViaShell`, `swipeSheetDown`) go to `scripts/lib/layout-support.mjs` when a moved check needs them; otherwise they stay in the runner.

## Acceptance Criteria

- [x] Those checks run from the three modules; the runner no longer declares them or their area-only helpers.
- [x] "Verifying a move" steps 1 to 3 hold (moved names: the five above).

## Blocked by

02
