# 03: The SRD Baseline carries spell Rolls

**Status:** done
**Landed:** merged; 94 SRD spells carry rolls and the files are otherwise unchanged; check:all and check:live (143) exit 0 on the ticket branch; the attack enrichment no longer reorders three SRD-named spells

Spec: `.scratch/spell-casting/spec.md`

## What to build

The bundled SRD spells get the same Rolls field through the grant enrichment step, so casting rolls without a sync.

## Owns

- AC-2: The SRD Baseline carries the same data

## Acceptance Criteria

- [x] AC-2: every SRD spell with such dice carries the field, and nothing else in the file changes.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-2 | the enrichment step | Red-green test of the enrichment function; a test on the tracked file; a diff summary showing only the new field. |

## Constraints

- `src/data/spells.json` changes only through `npm --prefix dnd5eToolsScrap run enrich:grants`, never by hand.
- Spell attack enrichment already works this way; follow it.

## Blocked by

02
