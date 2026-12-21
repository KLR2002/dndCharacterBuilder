# 10: Cast Mystic Arcanum, Innate Magic and at-will spells

**Status:** done
**Landed:** merged; red-green at arcanum, innate and at-will offers; Android arcanum, innate (used counter) and at-will rows opened at 320 and 393; the dice button can cover a Cast button at the edge of a scroll position, as it does for every right-aligned row control

Spec: `.scratch/spell-casting/spec.md`

## What to build

Mystic Arcanum, Innate Magic and at-will entries get the same Cast: it spends the entry's own use (or nothing at will), casts at the level that use gives, rolls with that source's ability, and concentrates like any other spell.

## Owns

- AC-4b: Spells that cost no slot
- AC-18b: Cast on other spells

## Acceptance Criteria

- [x] AC-4b: an at-will spell costs nothing; a Mystic Arcanum or Innate Magic spell costs its own use at the level that use gives, and is blocked with a reason once used.
- [x] AC-18b: Cast is on Mystic Arcanum, Innate Magic and at-will entries.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-4b | the cast rules module | Red-green tests, including a racial spell cast above its base level. |
| AC-18b | the Spells tab | Scoped `layout:check` at all four widths; browser run; mutation check on each wired callback. |

## Constraints

- The existing use ticks stay and stay editable.
- No slot casting of feat-granted spells.

## Blocked by

09
