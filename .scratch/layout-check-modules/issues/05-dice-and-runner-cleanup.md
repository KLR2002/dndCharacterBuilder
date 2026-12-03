# 05: Dice checks, and the runner without an inline list

**Status:** done
**Landed:** 20802f82, 57da5043. The runner is 584 lines with no inline check. Names unchanged (110 SRD, 135 integrated). Gate on 57da5043: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions", "Verifying a move" and "Acceptance").

## What to build

- `scripts/layout-checks/dice.mjs`: "Dice tray and Roll Log", "Dice batch", "Dice animation", "Dice throw animation", "Dice fresh page throw", "Dice fresh page tumble" and "Dice off canvas", with the canvas and sampling helpers (`TUMBLE_CANVAS`, `THROW_CANVAS`, `discPixelsOf`, `accentPixelsOnCanvas`, `startDieSampling`, `readDieSamples`, `findDiceButtonVsFlowFooter`, `waitForSavedDiceAnimation`, …) and `ACTIVE_SEED` access (a check that opens its own context needs the run's seed: expose it from the support module, set by the runner).
- The runner drops the inline `EXTRA_CHECKS` literal: the check list is the discovered modules only. Remove helpers nothing uses any more.
- The header comment of `scripts/layout-check.mjs` says that extra checks live in `scripts/layout-checks/`, one module per area, each exporting `checks`, discovered in file-name order, with shared helpers in `scripts/lib/layout-support.mjs`; trim the header's list of what is checked to what the runner itself still does, pointing at the folder for the rest.

## Acceptance Criteria

- [x] `grep -n "^async function check\|EXTRA_CHECKS = \[" scripts/layout-check.mjs` finds only the SCREENS walk (`checkScreens`, `checkExpected`, `checkNoShrinkRows` and the like), no extra check and no literal list.
- [x] "Verifying a move" steps 1 to 3 hold (moved names: the seven dice checks).
- [x] The header comment carries the pointer.

## Blocked by

04
