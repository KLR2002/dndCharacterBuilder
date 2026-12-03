# 01: Layout checks wait for the saved data to load

**Status:** done
**Landed:** 67f35a10. Red with a 1.5 s load delay and no wait (3 violations), green with the wait; five green runs at 768. Gate on 983c1a89: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

## What to build

The e2e web build exposes a marker once the app has loaded its saved data: `CharacterContext`'s `isLoading` turned false (settings, characters, folders and the catalog are in state). Same guard as the roll hooks in `src/context/RollLogContext.tsx:201` (web and `EXPO_PUBLIC_E2E === "1"` only), for example `window.__appReady = true`, removed on unmount. `gotoApp` in `scripts/layout-check.mjs:247` waits for the marker after `__publishRoll`, and any other navigation helper the layout scripts use to open the app (`scripts/lib/app-driver.mjs`, `scripts/lib/web-steps.mjs`, the scenarios runner) does the same where it reads screens.

Then the Skip beasts check no longer needs its own polling: `checkSkipBeastsSetting` drops `waitForBorder` and reads the row once after the reload, as it did before the CI flake.

## Acceptance Criteria

- [x] With the marker in place, `checkSkipBeastsSetting` reads the reloaded row once (no polling) and stays green at 320 and 768, five runs in a row at 768.
- [x] Removing the wait for the marker from `gotoApp` makes that check fail in at least one of five runs at 768, or, if the race does not reproduce locally, a temporary 1.5 s delay before `setIsLoading(false)` makes it fail without the wait and pass with it (show both).
- [x] A build without `EXPO_PUBLIC_E2E` defines no marker.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| Wait works | `ONLY="Settings skip beasts" WIDTHS=768 npm run layout:check` | the runs above, red without the wait (or with the delay), green with it |
| Nothing else regresses | scoped runs | `ONLY=Settings WIDTHS=320`, `ONLY=Builder WIDTHS=320`, and `ONLY=beasts WIDTHS=320 -- --integrated` green |

`npm run check:all` passes.

## Constraints

- The marker lives with the existing e2e hooks' pattern; no new environment variable.
- Do not change the app's loading behaviour or UI.

## Blocked by

None
