# 02: The builder sections always run on a Creation Step

**Status:** done
**Landed:** 4db12e19 (test wording in 983c1a89). The typecheck listed the one caller passing no step; no reachable !step branch. Gate on 983c1a89: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

## What to build

The free-form builder is gone: `BuilderTab`'s only caller, `src/app/build/[id].tsx:172`, always passes the open Creation Step (it returns before rendering when there is none). Yet `BuilderTab`, `ClassSteps`, `ClassLevelsSection`, `ClassListSection`, `AncestrySection` and `ClassProgressionSection` keep `step` optional and carry `!step` branches and comments for "the free-form builder, where everything renders at once". That dead mode hid a bug (state shared by two sections that never render together).

Make `step` required in each of those props (`CreationStepId`, or the narrower union the component takes today), delete the branches that run only without a step (for example `BuilderTab`'s section nav at `{!step && (`), simplify `(!step || step === "x")` to `step === "x"`, and rewrite the doc comments to describe the code as it is. Rewrite the "free-form builder" mention in `src/rules/creationFlow.ts` (`classStepMinLevel`'s comment) the same way; its behaviour does not change.

## Acceptance Criteria

- [x] No component under `src/components/builder/` or `src/components/tabs/BuilderTab.tsx` takes an optional `step`; `grep -rn "free-form builder" src` finds nothing; no `!step` branch is left in them.
- [x] Every Creation Step renders the same as before.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| Dead mode removed | typecheck | `npm run typecheck` passes; the grep above prints nothing |
| No regression | Creation Flow and Edit Build in a browser | `ONLY=Builder WIDTHS=320 npm run layout:check`, the same with `-- --integrated`, and `ONLY="Subclass step" WIDTHS=320 npm run layout:check -- --integrated` green; also the scenarios whose names contain `Creation` or `draft` if they exist (list the names you ran) |

`npm run check:all` passes.

## Constraints

- Behaviour-preserving refactor: no UI or rules change. If a `!step` branch turns out to be reachable, stop and report it instead of deleting it.

## Blocked by

None
