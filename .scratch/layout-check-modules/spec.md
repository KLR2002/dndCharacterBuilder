# Layout checks in one module per area

**Status:** ready-for-agent

## Problem

`scripts/layout-check.mjs` is 4,902 lines: the runner, its shared helpers, 38 extra checks and their `EXTRA_CHECKS` list. Every feature with a UI check adds its function in front of `EXTRA_CHECKS` and a line inside it, so two feature branches conflict there (PR 42 and PR 43 did; git interleaved the two new functions).

## Decisions

- **One module per area** under `scripts/layout-checks/`, for example `beasts.mjs`, `builder.mjs`, `level-up.mjs`, `wild-shape.mjs`, `dice.mjs`, `rolls.mjs`, `sheet.mjs`. Each exports `checks`: an array of `{ name, run, shot? }` entries, the same shape `EXTRA_CHECKS` holds today, plus an optional `integrated` flag: `integrated: true` runs only with `--integrated`, `integrated: false` only on the SRD Baseline, absent runs on both. The runner filters on the flag; a module exports every entry it has, whatever the catalog, so its `checks` array is never empty.
- **Auto-discovery.** The runner imports every `*.mjs` file in `scripts/layout-checks/`, sorted by file name, and appends their `checks` in that order. A new feature adds a file and edits nothing shared.
- **Shared helpers** (configuration constants such as `BASE`, `SHOTS`, `INTEGRATED`; `gotoApp`, `settle`, `maybeShot`, `shotFailed`, `closePage`, `readStoredCharacter`, `restoreSeededCharacter`, `waitForVisibleText` and the like) move to `scripts/lib/layout-support.mjs`. A helper used by one area moves with that area; a helper used by two or more goes to the support module. The runner keeps the server, the SCREENS walk (`checkScreens`, `visitScreen`, `checkExpected` and the finders they use), `checkWidth`, `runChecks` and `main`.
- **Seeds stay** in `scripts/lib/scenarios.mjs` (shared with the Android runner). Moving them is out of scope.
- **Order changes once.** All checks at one width share one browser context seeded once, so a check sees what earlier ones saved. Discovery puts checks in file-name order. The final gate runs the full suites; a check that turns out to depend on an earlier one is fixed in that check (it restores or seeds what it reads), never by renaming files to force an order.
- **Behaviour is unchanged otherwise**: the same scenario names, the same `ONLY`, `WIDTHS`, `SHOTS_ONLY`, `--integrated` and `--prod` handling, the same output.

## Acceptance

- `scripts/layout-check.mjs` holds no extra check function and no `EXTRA_CHECKS` literal; every extra check lives in a module under `scripts/layout-checks/`.
- The scenario names of a run are the same set as before the move, for the SRD Baseline and for `--integrated` (`ONLY=zzz npm run layout:check` and `ONLY=zzz npm run layout:check -- --integrated` print them and exit 2 without starting a server).
- A unit test imports every module in `scripts/layout-checks/` and fails when one does not export a non-empty `checks` array of `{ name: string, run: function }`, or when two entries share a name.
- `npm run check:all`, `npm run layout:check` (SRD, all widths) and `npm run layout:check -- --integrated` pass on the final tree.
- The header comment of `scripts/layout-check.mjs` says where a new check goes.

## Verifying a move

Every ticket that moves checks proves the move with:

1. **Same names.** Before the change, save `ONLY=zzz node --experimental-strip-types scripts/layout-check.mjs` output and the same with `-- --integrated`. After it, run both again. The two name lists match as sets (order may differ once discovered modules run after the inline list). Paste the comparison command and its result.
2. **Moved checks green.** `ONLY=<the moved check names, comma-separated> WIDTHS=320 npm run layout:check`, plus `-- --integrated` when a moved entry is integrated-only or reads the integrated catalog.
3. `npm run check:all` passes (it runs the module-shape test).

Moving code is the whole change: no edit to what a check does, except the import of what it uses. A failure in step 2 that the move did not cause (it fails on the base too) is reported, not fixed.

## Open risks

- A hidden dependency between checks surfaces only in the full suites at the gate.
- The Android runner (`scripts/lib/android-runner.mjs`) imports `scenarios.mjs`, not `layout-check.mjs`; confirm nothing else imports from `layout-check.mjs`.
