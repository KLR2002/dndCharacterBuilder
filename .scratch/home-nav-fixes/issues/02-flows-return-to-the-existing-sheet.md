# 02: Flows return to the sheet that opened them

**Status:** done
**Landed:** d103b06b; back navigation check red on all three trips then green at 320, 393, 768, 1280, and red again at 768 and 1280 with the old navigation restored; integrated layout:check at 320 green; Android: header Back after Edit Build with a step chip and system Back after Level up discard both land on Home.
**Blocked by:** None

## Bug

After Edit Build or Level up, the sheet's Back (top left) does not go to Home: it shows the sheet again, or the Edit Build screen. Cause, confirmed with the red check below: every exit from a flow back to the sheet calls `router.replace('/character/<id>')`, which replaces the flow screen but leaves the sheet that pushed it underneath, so the stack becomes Home → Sheet → Sheet. Step chips in the Creation Flow call `router.push('/build/<id>?step=…')`, adding one build screen per tap, so "Back to sheet" replaces only the top one and Back then lands on `/build/<id>`. Android's system Back walks the same stack.

## What to build

- `src/app/build/[id].tsx`:
  - `openStepById` uses `router.replace` instead of `router.push`, as Continue already does.
  - Every `router.replace(\`/character/${character.id}\`)` in `onPrimary` becomes `router.dismissTo(...)` with the same href. expo-router's `dismissTo` pops back to that route when it is in the stack and otherwise replaces the current screen, so "Create character" on a draft opened from Home behaves as before.
- `src/app/levelup/[id].tsx`: the `leaving` effect's `router.replace(\`/character/${id}\`)` becomes `router.dismissTo(...)`.
- Leave the draft redirects (`router.replace(\`/build/${id}\`)` in the sheet and level-up screens) and the "Go Back" not-found buttons as they are.

## Acceptance Criteria

- [x] `ONLY="back navigation" WIDTHS=393 npm run layout:check` goes from RED (3 violations: "Edit Build, Back to sheet" and "Level up, Cancel, Discard" land on `/character/char_rendar`; "Edit Build, another step, Back to sheet" lands on `/build/char_rendar`) to GREEN.
- [x] Scoped runs stay GREEN at 320: `ONLY="creation flow,level up,edit build,draft" WIDTHS=320 npm run layout:check` (if a term matches no scenario the script lists the names: pick the ones covering the Creation Flow, Edit Build and Level up).

## Verification

The red check is already committed (`scripts/layout-checks/backNavigation.mjs`). Paste its red output from before your change and its green output after.
