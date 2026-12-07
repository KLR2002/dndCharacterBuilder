# Spec: Nested folders, folder rename, drag-and-drop moves

**Status:** ready-for-human

Vocabulary: `GLOSSARY.md`, section "Organizing characters" (**Folder**, **Subfolder**, **Uncategorized**). Layout rules: `CODING_STANDARDS.md` section 7. UI copy: section 8.

## Problem

Home keeps folders flat. A player who runs several campaigns cannot group folders, cannot rename one, cannot create a folder while filing a character, and must open a dialog to move anything. The player needs folders inside folders, a rename, a "new folder" shortcut in the character's move dialog, and drag-and-drop between folders.

## Decisions (verbatim)

The request:

- "after tapping folder icon on character, alongside existing folders to move character, there should be also option to create folder from this place"
- "support of subfolders"
- "support of easier moving characters/folders to other folders by drag-and-drop"
- "support for renaming folders"

Round 1 answers ("1 - yes, 2 - a, 3 - yes, 4 - yes, 5 - yes, 6 - yes, 7 - yes, 8 - yes, 9 - yes"), each accepting the recommendation shown:

- Q1 Terms: "yes" to adding **Folder**, **Uncategorized** (the top level, outside every folder) and **Subfolder** (a folder whose parent is another folder).
- Q2 Subfolders on Home: "a" = nested accordions, no depth limit, indent capped at 3 levels.
- Q3 Deleting a folder that holds subfolders: "yes" = everything in it (characters and subfolders) moves up into its parent; for a top-level folder the parent is Uncategorized; nothing is deleted with the folder.
- Q4 "New folder" in the character's move dialog: "yes" = tapping it asks for a name, creates the folder, moves the character into it and closes the dialog.
- Q5 Folder actions: "yes" = the header's trash button becomes a "⋯" button opening a menu with Rename, New subfolder, Move to… and Delete.
- Q6 Drag and drop: "yes" to all four: long-press (about 400 ms) a character or folder header to pick it up and drop it on a folder header to move it inside, Uncategorized section moves it to the top level, on web a mouse press-and-drag does the same; drag changes the folder only, never the order; a folder cannot go into itself or its own subfolders; the folder-icon dialog and "Move to…" stay.
- Q7 Moving a folder without dragging: "yes" = "Move to…" opens the same dialog characters use, showing the whole folder tree, with the folder and its subfolders left out.
- Q8 Count badge: "yes" = counts every character inside, including subfolders.
- Q9 Duplicate names: "yes" = a name a sibling already has (ignoring letter case) is blocked on create, rename and move; the same name under different parents is allowed.

Round 2 answers ("10 - a, 11 - yes, 12 - yes, 13 - yes, 14 - yes, 15 - yes, 16 - yes, 17 - yes, 18 - yes"):

- Q10 "a" = one "New folder" row in the move dialog, always creating the folder in Uncategorized, same in a folder's "Move to…".
- Q11 "yes" = the move dialog shows every folder as an indented, fully expanded list, Uncategorized first; the item's current location is marked and cannot be tapped; a folder whose same-named sibling clash would result is greyed out.
- Q12 "yes" = inside a folder, subfolders come first, then characters; in the wide grid subfolders are full-width accordions above the card grid; Home's top level stays folders, then Uncategorized, then the wide-grid Drafts group.
- Q13 "yes" = hold about 400 ms to pick up (a quick swipe still scrolls); the item follows the finger and the folder header under it highlights; holding over a collapsed header for about 0.7 s expands it; the list scrolls by itself near the top or bottom edge; no vibration on pickup.
- Q14 "yes" = while a drag is in progress an "Uncategorized" drop zone shows at the top of the list; the wide-grid Drafts group is not a drop target.
- Q15 "yes" = a drop the rules refuse returns the item to where it was, the target never highlights, no message.
- Q16 "yes" = each folder's collapsed state is saved on the device with the folder.
- Q17 "yes" = while searching, only folders with a match somewhere inside are shown, expanded, without changing their saved collapse state; folders without a match are hidden.
- Q18 "yes" = Rename opens the name dialog with the current name filled in; "New subfolder" opens it empty and expands the parent once created; the confirm button is disabled while the name is empty or a sibling has it, and the second case shows "A folder with this name is already here."; the delete confirmation says "Everything inside moves to ‹parent›" (or "to Uncategorized").

Two details added at the spec checkpoint, adopted by default because the user moved on to ticketing without objecting:

- Deleting a folder whose subfolder name is already taken in the parent: the moved subfolder gets " (2)" added (then " (3)", and so on until free). Nothing is blocked or lost.
- On web a mouse starts a drag on press-and-move, with no 400 ms hold (a mouse cannot scroll by dragging). Touch keeps the hold.

## Acceptance Criteria

AC-1 to AC-5 and AC-10, AC-12, AC-14, AC-16, AC-18, AC-19 are tested without a browser. Folder and rule names are written with the Home labels the player sees.

### AC-1: Old and broken folder data

**Given** saved folders without `parentId` or `collapsed`, or a folder whose parent no longer exists, or a character whose folder no longer exists
**When** the folder tree is read
**Then** every such folder reads as top-level and expanded, such a character reads as Uncategorized, and every character keeps its saved `folderId`.

### AC-2: Sibling names

**Given** Uncategorized holds a folder "Camp" and the folder "Trips" holds a subfolder "Day 1"
**When** a name is checked among a folder's siblings
**Then** "camp" and " Camp " are taken among Uncategorized's folders; "Camp" is free under "Trips"; "Day 1" is free in Uncategorized; and renaming "Camp" to "camp" is allowed (a folder never clashes with itself).

### AC-3: Counts

**Given** "Trips" holds 1 character and its subfolder "Day 1" holds 2, with "Day 1" holding a subfolder with 1
**When** counts are read
**Then** "Trips" counts 4, "Day 1" counts 3, and a character outside "Trips" is not counted.

### AC-4: Indent level

**Given** folders nested 1, 2, 3, 4 and 5 deep
**When** their indent levels are read
**Then** they are 0, 1, 2, 3 and 3: depth, capped at 3.

### AC-5: Create a folder (provider)

**Given** the provider holds a folder "Trips"
**When** `createFolder(" Day 1 ", "trips-id")` is called
**Then** the folder "Day 1" exists under "Trips", trimmed, and is saved; `createFolder("", …)` and a name a sibling has are rejected with an error and leave folders and storage unchanged; two concurrent creates of the same name under the same parent accept one and reject the other.

### AC-6: Nested display

**Given** a seeded folder "Trips" holding a subfolder "Day 1" holding a character, plus a character directly in "Trips"
**When** Home opens at 320, 393, 768 and 1280 px
**Then** "Day 1" shows as an accordion inside "Trips", indented, subfolders before characters; collapsing "Trips" hides everything inside it; at 1280 px the subfolder is a full-width row above the card grid; nothing overflows or squeezes.

### AC-7: Folder menu

**Given** a folder header on Home
**When** the player taps its "⋯" button
**Then** a menu opens whose entries each work; the trash button is gone; the button is at least 44 dp; at phone widths the header does not overflow.

### AC-8: New subfolder

**Given** the folder menu is open on "Trips"
**When** the player taps New subfolder, types "Day 1" and confirms
**Then** the dialog was empty at first; "Day 1" appears inside "Trips", which is expanded; with an empty name or a name a sibling has, confirm is disabled, the second case showing "A folder with this name is already here."

### AC-9: Count badge on Home

**Given** "Trips" is collapsed and holds characters only in a subfolder
**When** Home shows its header
**Then** the badge shows the count of AC-3, not 0.

### AC-10: Rename a folder (provider)

**Given** the provider holds "Trips" with a subfolder and a character, and a sibling "Camp"
**When** `renameFolder` is called with " Journeys ", then with "camp"
**Then** the first renames and saves it, leaving its subfolder and character untouched; the second is rejected and leaves data unchanged; an empty name is rejected.

### AC-11: Rename dialog

**Given** the folder menu is open on "Trips"
**When** the player taps Rename
**Then** the dialog opens with "Trips" filled in; confirm is disabled for an empty or taken name with the AC-8 line; confirming a valid name changes the header.

### AC-12: Delete a folder (provider)

**Given** "Trips" holds a character and a subfolder "Day 1" (itself holding a character), "Trips" sits in "Roads", and "Roads" already has a folder "Day 1"
**When** `deleteFolder` is called on "Trips"
**Then** the character's folder becomes "Roads"; "Day 1" moves to "Roads" as "Day 1 (2)" with its own contents intact; no character is deleted; deleting a top-level folder moves its contents to Uncategorized; storage holds the result.

### AC-13: Delete confirmation

**Given** the folder menu is open on a nested folder inside "Roads", then on a top-level folder
**When** the player taps Delete
**Then** the confirmation reads "Everything inside moves to Roads", then "Everything inside moves to Uncategorized"; confirming leaves the contents visible one level up.

### AC-14: Collapsed state (provider)

**Given** the provider holds a folder
**When** `setFolderCollapsed(id, true)` is called and the app reloads its data
**Then** the folder reads collapsed; setting it back reads expanded.

### AC-15: Collapsed state on Home

**Given** a player collapses a folder on Home
**When** the page is reloaded
**Then** the folder is still collapsed, and expanding it again is also remembered.

### AC-16: Search tree

**Given** folders "Trips" (holding "Day 1", holding the character "Aria") and "Camp" (holding "Bo"), "Trips" saved collapsed
**When** the tree is read for the query "aria"
**Then** "Trips" and "Day 1" are visible and expanded, "Camp" is not visible, and the saved collapsed value of "Trips" is unchanged; the empty query shows both folders with their saved states.

### AC-17: Search on Home

**Given** the folders of AC-16 on Home
**When** the player types "aria" in the search bar, then clears it
**Then** only "Trips" and "Day 1" show, expanded, with "Aria"; clearing restores every folder and its saved state; a folder with no match is not listed.

### AC-18: Allowed moves

**Given** folders "Roads" > "Trips" > "Day 1", a sibling "Camp", a folder "Misc" holding a folder "Trips"
**When** the allowed targets of "Trips" are read
**Then** "Trips" and "Day 1" are not targets (itself and its subtree); "Misc" is a target that clashes with its own "Trips" and is flagged so; Uncategorized and "Camp" are targets; "Roads" (the current parent) is marked current; for a character every folder and Uncategorized is a target except its current place.

### AC-19: Move a folder (provider)

**Given** the folders of AC-18
**When** `moveFolder` is called to move "Trips" into "Camp", then into "Day 1", then into "Misc"
**Then** the first re-parents and saves it; the second and third are rejected and leave data unchanged; moving to Uncategorized sets its parent to none.

### AC-20: Move dialog

**Given** the move dialog open for a character, then for a folder (from Move to… in the folder menu)
**When** it renders
**Then** it lists Uncategorized first and the whole tree below, indented and expanded whatever Home has collapsed; the current place is marked and cannot be tapped; for a folder its own subtree is absent and a clashing target is greyed and cannot be tapped; tapping a free target moves the item and closes the dialog; the old "Uncategorized (No Folder)" wording is gone and the glossary's avoid list gets "no folder" again.

### AC-21: New folder row

**Given** the move dialog open for a character, or for a folder
**When** the player taps New folder, types a name and confirms
**Then** the folder is created in Uncategorized (a name clash there is refused as in AC-8), the item is inside it, and the dialog is closed.

### AC-22: Drag a character onto a folder (web)

**Given** Home with folders and a character, in a browser
**When** the mouse presses the character, moves onto a folder header and releases
**Then** while over a header it is highlighted, and on release the character is in that folder and the card is gone from its old place; releasing over the character's own folder, or anywhere that is not a header, changes nothing.

### AC-23: Drag a character (Android)

**Given** Home on the Android emulator
**When** a character is held about 400 ms and dragged onto a folder header, and separately swiped quickly
**Then** the hold picks it up and the drop moves it; the quick swipe scrolls the list and picks nothing up.

### AC-24: Drag a folder onto a folder (web)

**Given** Home with a folder "Trips" and a folder "Camp", in a browser
**When** the mouse drags "Trips" onto "Camp"'s header and releases
**Then** "Trips" is inside "Camp", with its contents.

### AC-25: Uncategorized drop zone (web)

**Given** a character inside a folder and no uncategorized character, in a browser
**When** a drag starts
**Then** an "Uncategorized" drop zone shows at the top, hidden again when the drag ends; dropping there moves the item to the top level; the wide-grid Drafts group is not a target.

### AC-26: Refused drops (web)

**Given** a folder "Trips" with a subfolder "Day 1", and a folder "Misc" already holding a folder "Trips"
**When** "Trips" is dragged over itself, over "Day 1" and over "Misc"
**Then** none of them highlights; releasing on them leaves every folder where it was and shows no message.

### AC-27: Drag a folder (Android)

**Given** Home on the Android emulator
**When** a folder header is held about 400 ms and dragged onto another folder header
**Then** the folder moves inside it with its contents.

### AC-28: Hover to expand

**Given** a collapsed folder "Trips" with a subfolder, a drag in progress, in a browser
**When** the pointer stays over its header for about 0.7 s
**Then** "Trips" expands and its subfolder can be targeted; leaving the header earlier does not expand it; a folder expanded this way stays expanded after the drop.

### AC-29: Auto-scroll

**Given** a long Home list and a drag in progress, in a browser
**When** the pointer is held near the bottom edge of the list, then near the top
**Then** the list scrolls down, then up, by itself until the pointer leaves the edge or the list ends.

## Architecture Constraints

- `Folder` gains `parentId: string | null` (absent reads as `null`) and `collapsed?: boolean`. `Character.folderId` is unchanged. There is no storage version bump: `migrateIfNeeded` already keeps folder records verbatim. The web and E2E seeds gain nested folders; the seed shape and the existing "Camp" folder with its badge stay (the "New character draft folder" check must still pass).
- Every tree question (sibling names, counts, indent, allowed moves and targets, search visibility) is answered by pure functions in one module, `src/rules/folderTree.ts`, which the provider, Home and the dialogs all call. Nothing else reimplements them.
- The provider validates inside its updater against the latest folders, never against a render snapshot, because operations are issued back to back (see the concurrent creates in `checks/context.test.ts`).
- `src/app/index.tsx` is already 931 lines. The folder UI (section, header, menu, dialogs, drag) lives in new files under `src/components/home/`; the page composes them.
- No new native dependency: F-Droid builds from source. `react-native-gesture-handler` and `react-native-reanimated` are installed (reanimated is used by the dice, gesture handler by nothing yet); `PanResponder` is also available. The drag ticket picks one, and it must work on web and Android.
- UI copy follows `CODING_STANDARDS.md` section 8: no help text for drag, no explanation of the "(2)" suffix; the only new sentences are those quoted in the criteria. Layout follows section 7 (rows wrap, no fixed-size text controls, the Android input props on the name input, touch targets 44 dp).
- Existing accessibility labels and test IDs that layout checks use (`Toggle folder …`, `Move … to folder`, `home-entry-…`, `home-header-folder`) stay, or the same ticket updates the checks.
- Dialogs use the shared shell `src/components/ui/Modal.tsx`.

## Verification Map

| Criterion | Seam | Oracle and evidence |
| --- | --- | --- |
| AC-1 to AC-4, AC-16, AC-18 | `src/rules/folderTree.ts` | New `checks/folderTree.test.ts`, literal expected values, red first. `npm run check:all`. |
| AC-5, AC-10, AC-12, AC-14, AC-19 | Provider (`CharacterContext`) and storage | `checks/context.test.ts` (and `checks/storage.test.ts` for the saved fields); the result is read back through `storage.load*`. |
| AC-6 to AC-9, AC-11, AC-13, AC-15, AC-17, AC-20, AC-21 | Home in the browser | New scenarios in `scripts/layout-checks/folders.mjs` over a nested seed; `ONLY=folder WIDTHS=320 npm run layout:check` while building; the full `npm run layout:check` at the gate. |
| AC-22, AC-24 to AC-26, AC-28, AC-29 | Home in the browser | The same module, driving the real mouse with Playwright. |
| AC-23, AC-27 (and the dialogs of AC-8, AC-11, AC-20 on a phone) | Android emulator | `npm run layout:android` with `ONLY` set to the folder scenarios (`docs/agents/driving-the-android-emulator.md`), screenshots opened and looked at. |

## Out of Scope

Reordering by drag, haptics, folder colours or icons, multi-select, undo, deleting a folder together with its contents, a depth limit, a "+" per folder inside the move dialog, moving things from screens other than Home.

## Open Risks

- The native drag (hold versus scroll inside a `ScrollView`, drop-target hit testing, auto-scroll) is the riskiest piece and is only provable on the emulator. The drag tickets run early and each proves its path on Android before the next builds on it. Owner: ticket slicing.
- A hidden dependency between the new folder check and the shared seed shows only in the full layout suite at the gate.
- Touch browsers (a phone or tablet web build): a coarse pointer uses the hold gesture with `touch-action: pan-y`, so a vertical swipe on a row scrolls the list; after a hold the browser takes over a VERTICAL move (the drag is cancelled with no drop), so only a horizontal touch drag works there. The Move dialog is the route on touch browsers; the Android app is unaffected. Accepted over an unscrollable list.
- Creating a subfolder while a search is active expands its parent and so writes the parent's saved collapsed state; "New subfolder expands the parent" wins over "search leaves saved state alone" for that one case.
- `deleteFolder` saves the folders first and the characters second; if the second save fails, the moved characters still name the deleted folder and read as Uncategorized (nothing is lost, they are not filed in the parent).
