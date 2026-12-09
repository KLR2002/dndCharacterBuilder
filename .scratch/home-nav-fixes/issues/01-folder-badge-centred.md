# 01: Folder count badge centred on the folder name

**Status:** done
**Landed:** abee9fe1; folder badge check red (3px above) then green at 320, 393, 768, 1280; full SRD layout:check green apart from the back check's phone-only menu step, fixed in e4fe0477; Android 393dp Home screenshot shows centred badges.
**Blocked by:** None

## Bug

On Home, a folder header's count badge sits at the top of the header row instead of beside the folder name (user screenshot, Android; 3px on web at 393, much more on a phone where the row is taller). Cause: `Badge` (`src/components/ui/Badge.tsx`) sets `alignSelf: "flex-start"`, which overrides the header row's `alignItems: "center"` (`src/components/home/FolderSection.tsx`, the `Badge` in the header Pressable and the one in the drag copy).

## What to build

Both count badges in `FolderSection.tsx` are centred vertically on the row: pass `style={{ alignSelf: "center" }}` (or a named style in the file's StyleSheet) to those two `Badge`s. Do not change `Badge.tsx`: other badges rely on its default.

## Acceptance Criteria

- [x] `ONLY="folder header badge" WIDTHS=393 npm run layout:check` goes from RED (each header "count badge is 3px above the name's centre") to GREEN.
- [x] `ONLY="folder" WIDTHS=320 npm run layout:check` stays GREEN.

## Verification

The red check is already committed (`checkFolderBadgeCentred` in `scripts/layout-checks/folders.mjs`). Paste its red output from before your change and its green output after.
