# 05: Missing books after an import

**Status:** done
**Landed:** merged into feat/character-export (check:all green)

Spec: `.scratch/character-export/spec.md`

## What to build

A function beside `checkActiveBooksIntegrity` (`src/rules/builderTransitions.ts`) that takes characters, the active books and a compendium, and returns the distinct book codes those characters use that the compendium does not admit. It reads the same sources `checkActiveBooksIntegrity` reads (race, subrace, classes, subclasses, background, feats); share that reading instead of copying it. With nothing missing it returns an empty list.

## Owns

- AC-10: Missing books

## Acceptance Criteria

- [x] AC-10: characters using a non-admitted book give that book's code once, however many characters or picks use it; characters using only admitted books (and SRD, and custom backgrounds) give an empty list.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-10 | the new function | Red-green tests with `makeChar()` from `checks/testUtils.ts` and a compendium that does not admit a book. Mutation check: drop the de-duplication and drop one source (for example feats) and each makes a test fail. |

## Constraints

- `checkActiveBooksIntegrity`'s output must not change; its existing tests stay green.
- No UI in this ticket.

## Blocked by

None
