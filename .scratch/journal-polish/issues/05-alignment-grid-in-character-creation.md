# 05: Alignment grid in character creation

**Status:** done
**Landed:** 76310384, AC-10 verified at 320, 393, 768, 1280; red before the change; update-call mutation red. AC-13 verified on the emulator (393 and 320 dp screenshots; tap, tap again and tap beside on Details and Journal).
**Blocked by:** 04

Spec: `.scratch/journal-polish/spec.md`.

## What to build

The Creation Flow's Details step uses the same alignment grid in place of its text field. The choice shows in Review and on Home once the character is finished, and having none blocks nothing.

## Owns

- AC-10: Grid in character creation
- AC-13: Grid on Android

## Acceptance Criteria

- [x] AC-10 and AC-13 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-10 | Web app | interaction check on the Details step: pick, change, clear, Review row, Continue with none; layout at 320, 393, 768, 1280 |
| AC-13 | Android app | after all merges: `npm run layout:android` on the Journal and Details scenarios plus tap and tap-again; screenshots opened |
| mutation | Details step | remove the update call: the check fails |

## Constraints

- The same component as the Journal tab; no second copy of the nine values.
- The "Alignment" label stays.
