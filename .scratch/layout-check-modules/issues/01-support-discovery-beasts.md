# 01: Support module, discovery, and the beasts checks

**Status:** done
**Landed:** a1dba77a. The module-shape test was red on the missing folder, then green. Names unchanged (110 SRD, 135 integrated). Gate on 57da5043: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

Spec: `.scratch/layout-check-modules/spec.md` (read "Decisions" and "Verifying a move").

## What to build

- `scripts/lib/layout-support.mjs`: the configuration constants and the helpers the beasts checks need from the runner, exported; the runner imports them from there instead of declaring them. Move only what this ticket's checks use, plus what the runner shares with them; later tickets move more.
- Discovery in the runner: import every `*.mjs` in `scripts/layout-checks/` sorted by file name (top-level `await import(pathToFileURL(...))`), and build the run's check list as the inline `EXTRA_CHECKS` followed by each module's `checks`. `scenarioNames`, `selected`, `unmatchedOnlyTerms` and `checkWidth` read that combined list.
- `scripts/layout-checks/beasts.mjs`: the four beasts checks ("Settings skip beasts", "Settings download beasts", "Features beasts notice", "Wild Shape browser beasts notice") with `STUB_BESTIARY_BEASTS`, `stubBestiary`, `readSavedCatalog`, `BEASTS_NOTICE_TEXT`, `MM_REMINDER_TEXT`, `findBeastsNoticeRow` and `waitForSavedSkipBeasts`; their entries leave the inline list.
- `checks/layoutCheckModules.test.ts`: imports every module in `scripts/layout-checks/` and fails when one does not export a non-empty `checks` array of `{ name: string, run: function }`, or when two entries across modules share a name. Red first: write it against an empty folder or a module with a broken export and paste the failure.

## Acceptance Criteria

- [x] The four beasts checks run from `scripts/layout-checks/beasts.mjs`; the runner no longer declares them or their helpers.
- [x] The module-shape test exists, was red, and passes.
- [x] "Verifying a move" steps 1 to 3 hold (moved names: the four above; include `-- --integrated`).

## Constraints

- No behaviour change to any check (spec, "Verifying a move").
- The support module imports nothing from the runner (no cycle).

## Blocked by

None
