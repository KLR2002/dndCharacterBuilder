# 10: One reader of condition names

**Status:** done
**Landed:** 9d89e642; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

A guard test, in the style of `checks/proficiencyReadersGuard.test.ts`, that fails when any module under `src/` other than the conditions module (and `concentration.ts`'s own Concentration name) matches a condition name or the Exhaustion string form. Move any remaining reader the guard finds.

## Owns

- The spec's verification risk: a tab or modal still reads a raw condition name

## Acceptance Criteria

- [x] The guard passes on the integrated tree and fails against a planted component that matches "Poisoned".

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| The guard | `checks/` guard test | Red against a planted reader, then green once it is removed; `npm run check:all`. |

## Constraints

- Move readers by calling the conditions module; do not allowlist a reader without saying why in the report.

## Blocked by

02, 03, 04, 05, 06, 07, 08, 09
