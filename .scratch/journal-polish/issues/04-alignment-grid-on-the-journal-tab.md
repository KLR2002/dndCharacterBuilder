# 04: Alignment grid on the Journal tab

**Status:** done
**Landed:** a78c20e6, check:all green; alignment checks green at 320, 393, 768, 1280; unit tests red first; store-call and selected-state mutations red. Axis headings removed before merge (variant C has none).
**Blocked by:** None

Spec: `.scratch/journal-polish/spec.md`.

## What to build

On the Journal tab, Gender is a full-width field and under it a compact 3x3 alignment grid replaces the alignment text field and the pills. The selected cell's full name shows to the right; tapping it again clears it. The nine values and the tap rule are a pure module, the grid one component.

## Owns

- AC-8: Alignment choice rules
- AC-9: Grid on the Journal tab
- AC-11: A value outside the nine
- AC-12: Accessible and fits every width

## Acceptance Criteria

- [x] AC-8, 9, 11, 12 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-8 | `src/rules/alignment.ts` | unit tests red first |
| AC-9, 11 | Web app | interaction check: select, change, clear, reload, tap beside; a seeded "Unaligned" character on Home and the Journal tab; Review for it |
| AC-12 | Web app | layout check at 320, 393, 768, 1280: cells at least 44 px, button role, full-name label, selected state, nothing overflows; screenshots opened |
| mutation | grid and tab | remove the store call in the grid's tap: the check fails; remove the selected state: the check fails |

## Constraints

- Visual reference: variant C in `src/components/prototype/alignmentGridPrototype.tsx` on branch `prototype/alignment-grid` (read with `git show`), without its tap-outside clearing. Do not merge or copy the prototype's switcher.
- `Character.alignment` stays a string. No migration. No help text.
- `ALIGNMENT_OPTIONS` and the "Unaligned" pill go.
