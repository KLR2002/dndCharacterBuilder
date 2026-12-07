# 11: Drag a folder, the Uncategorized drop zone, refused drops

**Status:** done
**Landed:** 9b114840. check:all green; ONLY=folder layout check green at 320 and 1280; three mutations red (highlight ignores the rule, zone never hides, no moveFolder on drop). dropAllowed uses moveTargets (one rule). Drop zone is an absolute bar pinned at the top of the list area. Android folder drag verified in the final native pass.
**Blocked by:** 08, 10

Spec: `.scratch/nested-folders/spec.md`.

## What to build

A folder header can be picked up like a character and dropped on another folder header to move it (with its contents) inside. While any drag is in progress an "Uncategorized" drop zone shows at the top of the list, even when that section is empty; dropping there moves the item to the top level. The wide-grid Drafts group is not a target. A target the allowed-moves rule (ticket 08) refuses never highlights and a drop there leaves everything where it was, with no message.

## Owns

- AC-24: Drag a folder onto a folder (web)
- AC-25: Uncategorized drop zone (web)
- AC-26: Refused drops (web)
- AC-27: Drag a folder (Android)

## Acceptance Criteria

- [x] AC-24 to AC-27 as written in the spec.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-24, 25, 26 | Home in the browser | extend `scripts/layout-checks/folders.mjs` with real mouse drags: folder onto folder, item onto the zone with an empty Uncategorized, drops on itself, its subfolder and a clashing folder; the zone is gone after the drag; `ONLY=folder` at 320 and 1280 |
| AC-27 | Android emulator | `npm run layout:android` with `ONLY` on the folder scenarios; a held folder dragged into another; screenshots opened and looked at |
| mutation | Home | make the highlight ignore the allowed-moves rule: the refused-drop check fails; delete the zone's hide-after-drag: the check fails |

## Constraints

- Targets come from the same allowed-moves function the move dialog and provider use; the drag adds no second rule.
- No message on a refused drop; no new copy except the zone's label "Uncategorized".
