# 02: Builder and Level-Up Flow checks

**Status:** done
**Landed:** 63ecebe6, 6bd9a653, e2a146af. The flag check was red on a temporary non-boolean fixture. Names unchanged (110 SRD, 135 integrated). Gate on 57da5043: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions" and "Verifying a move").

## What to build

- `scripts/layout-checks/builder.mjs`: "Builder ASI feat Fighting Initiate" and "Subclass step keeps its list" (both `integrated: true`), with `controlDisabled` if only they use it.
- `scripts/layout-checks/level-up.mjs`: every "Level-Up Flow …" check, "Level up hidden at level 20", "Spells after level-up", and "Level-Up Flow replace a spell" (`integrated: false`), with `LU_ID`, `LU_NAME`, `continueFlow`, `openLevelUp`, `learnDueSpells`, `walkToReview`, `continueEnabledSoon`, `openAsiFeatStep` and the other helpers only they use.
- Helpers both areas or the runner use (for example `readStoredCharacter`, `restoreSeededCharacter`, `waitForVisibleText`) go to `scripts/lib/layout-support.mjs`.

## Acceptance Criteria

- [x] Those checks run from the two modules; the runner no longer declares them or their area-only helpers.
- [x] "Verifying a move" steps 1 to 3 hold (moved names: all of the above; run `-- --integrated` for the builder module).

## Blocked by

01

## Also in this ticket

- The runner filters discovered entries on the `integrated` flag (spec, "Decisions"): `true` only with `--integrated`, `false` only on the SRD Baseline, absent on both. The module-shape test also fails when `integrated` is present and not a boolean.
