# 12: Hover to expand and auto-scroll

**Status:** done
**Landed:** 3cb87947. check:all green; ONLY=folder layout check green at 320; expand-call, expand-timer and scroll-step mutations red. hoverStep and autoScrollDirection are pure with 12 unit tests. Touch behaviour (hold, auto-scroll with scrollEnabled false, content-size re-measure) is verified in the final native pass.
**Blocked by:** 10

Spec: `.scratch/nested-folders/spec.md`.

## What to build

During a drag, holding the pointer over a collapsed folder's header for about 0.7 s expands it so its subfolders can be targeted (it stays expanded after the drop and is saved as such). Holding the pointer near the top or bottom edge of the list scrolls it by itself until the pointer leaves the edge or the list ends.

## Owns

- AC-28: Hover to expand
- AC-29: Auto-scroll

## Acceptance Criteria

- [x] AC-28 and AC-29 as written in the spec.
- [x] Both work with touch on the emulator as well (checked there, not owned as a separate criterion).

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-28 | Home in the browser | extend `scripts/layout-checks/folders.mjs`: hover 0.7 s expands, leaving at 0.3 s does not; `ONLY=folder WIDTHS=320` |
| AC-29 | Home in the browser | a long seeded list, the mouse held near the bottom edge scrolls down, near the top scrolls up |
| touch | Android emulator | `npm run layout:android` with `ONLY` on the folder scenarios; screenshots opened and looked at |
| mutation | Home | delete the expand timer: the check fails; delete the scroll step: the check fails |

## Constraints

- The 0.7 s and edge-size values are named constants in the drag module, not literals in the page.
- Timers are cleared when the drag ends or the page unmounts.
