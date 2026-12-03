# 05: Dice checks, and the runner without an inline list

**Status:** ready-for-agent

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions", "Verifying a move" and "Acceptance").

## What to build

- `scripts/layout-checks/dice.mjs`: "Dice tray and Roll Log", "Dice batch", "Dice animation", "Dice throw animation", "Dice fresh page throw", "Dice fresh page tumble" and "Dice off canvas", with the canvas and sampling helpers (`TUMBLE_CANVAS`, `THROW_CANVAS`, `discPixelsOf`, `accentPixelsOnCanvas`, `startDieSampling`, `readDieSamples`, `findDiceButtonVsFlowFooter`, `waitForSavedDiceAnimation`, …) and `ACTIVE_SEED` access (a check that opens its own context needs the run's seed: expose it from the support module, set by the runner).
- The runner drops the inline `EXTRA_CHECKS` literal: the check list is the discovered modules only. Remove helpers nothing uses any more.
- The header comment of `scripts/layout-check.mjs` says that extra checks live in `scripts/layout-checks/`, one module per area, each exporting `checks`, discovered in file-name order, with shared helpers in `scripts/lib/layout-support.mjs`; trim the header's list of what is checked to what the runner itself still does, pointing at the folder for the rest.

## Acceptance Criteria

- [ ] `grep -n "^async function check\|EXTRA_CHECKS = \[" scripts/layout-check.mjs` finds only the SCREENS walk (`checkScreens`, `checkExpected`, `checkNoShrinkRows` and the like), no extra check and no literal list.
- [ ] "Verifying a move" steps 1 to 3 hold (moved names: the seven dice checks).
- [ ] The header comment carries the pointer.

## Blocked by

04
