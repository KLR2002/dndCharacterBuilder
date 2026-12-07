# 01: Upload a portrait without a crop

**Status:** done
**Landed:** 3f6717d2, AC-2 verified: portrait layout check green at 320 and 1280, red with contain/stretch. AC-1 verified on the emulator: no crop screen, saved file byte-identical to a wide transparent WebP, fullscreen shows all of it.
**Blocked by:** None

Spec: `.scratch/journal-polish/spec.md`.

## What to build

Picking a portrait with Upload Art keeps the picture as it is: Android shows no crop screen. The square thumbnails on the Journal tab and Home are filled from the centre of a non-square picture without stretching, and the fullscreen view shows the whole picture.

## Owns

- AC-1: No crop step on Android
- AC-2: Square thumbnails show the centre

## Acceptance Criteria

- [x] AC-1 and AC-2 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-2 | Web app | a seeded non-square portrait; a layout check that both thumbnails are square and crop from the centre; screenshot opened and looked at |
| AC-1 | Android app | after all merges: a wide picture pushed to the emulator, picked, fullscreen view screenshot opened and looked at |

## Constraints

- The picker runs at quality 1, so Android copies the picked file unchanged (below 1 it re-encodes it and drops WebP transparency). No editing, rotating or storage change for the file.
- No new dependency.
