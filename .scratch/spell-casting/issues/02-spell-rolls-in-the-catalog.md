# 02: The scraper builds spell Rolls

**Status:** done
**Landed:** merged with a repair; check:all 350 scraper tests and check:live 143 pass in the ticket worktree; reviewed overrides restate dice for three spells and can go stale if the source changes

Spec: `.scratch/spell-casting/spec.md`

## What to build

Each catalog spell that has damage, healing or temporary hit point dice carries them as structured data: base dice, damage type where the source names one, the increase per slot level (including every-other-level steps), the cantrip dice by character level, and whether the spellcasting modifier is added. The data comes from the source's own tags and cantrip scaling data. The catalog format goes to 19.

## Owns

- AC-1: Spell dice from the source

## Acceptance Criteria

- [x] AC-1: the fields above are present; scaling prose adds no extra Roll; identical dice of the same type appear once; a spell with none of these dice carries no Rolls; dice that are neither damage, healing nor temporary HP are left out.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-1 | the spell scraper | Red-green scraper tests on invented raw records, one per shape. `npm run check:live`. The report lists every SRD-marked spell with more than one set of dice. |

## Constraints

- ADR 0028 and ADR 0015: data from the source, reviewed overrides for text that cannot be parsed, no spell named in `src/`.
- One optional field on the spell type in the app and in the scraper's model.
- `REQUIRED_CATALOG_FORMAT` becomes 19.
- Does not touch `src/data/` (ticket 03).

## Blocked by

None
