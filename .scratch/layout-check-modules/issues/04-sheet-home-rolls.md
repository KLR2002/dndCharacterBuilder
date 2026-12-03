# 04: Sheet chrome, home and roll checks

**Status:** done
**Landed:** 980ecb91. Names unchanged (110 SRD, 135 integrated). Gate on 57da5043: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions" and "Verifying a move").

## What to build

- `scripts/layout-checks/sheet.mjs`: "Sheet chrome" and "Home layout", with the helpers only they use.
- `scripts/layout-checks/rolls.mjs`: "Actions rolls" and "Stats rolls", with the helpers only they use.
- Shared helpers go to `scripts/lib/layout-support.mjs` as the spec says.

## Acceptance Criteria

- [x] Those checks run from the two modules; the runner no longer declares them or their area-only helpers.
- [x] "Verifying a move" steps 1 to 3 hold (moved names: the four above).

## Blocked by

03
