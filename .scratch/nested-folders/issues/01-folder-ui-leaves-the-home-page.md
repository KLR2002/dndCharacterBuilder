# 01: Folder UI leaves the Home page

**Status:** done
**Landed:** 59b75292. check:all green (hook run), ONLY=folder layout check green at 320 and 393, before/after Home screenshot at 393 matches; index.tsx 931 to 725 lines.
**Blocked by:** None (can start immediately)

Spec: `.scratch/nested-folders/spec.md` (read "Architecture Constraints").

## What to build

A behaviour-neutral prefactor. Home's folder UI moves out of `src/app/index.tsx` into new components under `src/components/home/`: the folder section (accordion header, its count badge, delete button, the characters inside), the "New Folder" name dialog and the "Move to Folder" dialog. The page composes them. Nothing the player sees or the layout checks read changes: same labels, same test IDs, same order, same copy.

## Owns

No acceptance criterion: this ticket only makes room for the later ones, so two tickets never edit the same 931-line page.

## Acceptance Criteria

- [x] `src/app/index.tsx` no longer declares the folder section, the new-folder dialog or the move dialog; each lives in a file under `src/components/home/`.
- [x] Home looks and behaves exactly as before: the existing "New character draft folder" layout check passes and a before/after screenshot at 393 px of the seeded Home matches.
- [x] `src/app/index.tsx` is shorter than before the change.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| all | Home in the browser | `npm run check:all`; `ONLY=folder WIDTHS=320 npm run layout:check` green; two screenshots (before, after) opened and compared |

## Constraints

- No behaviour change, no copy change, no new prop that a later ticket might want. Existing accessibility labels and test IDs stay (`Toggle folder …`, `Delete folder …`, `Move … to folder`, `home-entry-…`).
- Components take plain props and callbacks; they do not read the provider themselves unless the page already did so for that piece.
- Follow `CODING_STANDARDS.md` section 7 for anything you touch.
