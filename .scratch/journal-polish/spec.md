# Spec: Journal polish (portrait without crop, clean race lore, alignment grid)

**Status:** ready-for-human

Vocabulary: `GLOSSARY.md` (**Character**, **Alignment**). Layout rules: `CODING_STANDARDS.md` section 7. UI copy: section 8.

## Problem

On the Journal tab, a phone forces an uploaded picture into a square crop; the race's Lore & Biology card is broken up by "Overview" boxes holding only "#" and repeats every section; and alignment is a free-text field with a row of pills. The player needs their picture kept whole, a clean lore card, and the classic 3x3 alignment chart, also during character creation.

## Decisions (verbatim)

The request:

- "on mobile, when user upload image, it is forced to be cutted to square format, could you remove that?"
- "lore & biology section have this weird # breaks: [...] , get rid of them"
- "i think it will be nicer if chose of alignment was in form of classic 3x3 square. If user wants their character to be alligned, taps option on square, if not - taps out. Square should appear on character creation too. Make some little prototype to show how this should look"

Answers ("1 - no crop step, 2 - yes, 3 - C, 4 - tap again, 5 - yes, 6 - yes, 7 - nested folders are pushed and merged already, you can cut new branch", then "8 - yes, 9 - yes, 10 - yes"):

- Q1 Upload: "no crop step" = choosing a picture saves it as it is; square thumbnails show its centre, the fullscreen view shows the whole picture.
- Q2 Lore: "yes" = no "#" or empty "Overview" sections, each section shown once, Languages gets the speech-bubble icon.
- Q3 Prototype variant: "C" = compact grid with the selected name to its right.
- Q4 Clearing: "tap again" = tapping the selected cell clears it.
- Q5 "yes" = the grid replaces the free-text field and the pills on the Journal tab and the free-text field in creation; "Unaligned" goes away; a stored value outside the nine stays saved, still shows on Home and in Review, with no cell highlighted until one is tapped.
- Q6 "yes" = the centre cell keeps saving "True Neutral".
- Q7 branch: from `origin/master`, which has nested folders (`feat/journal-polish`).
- Q8 "yes" = on the Journal tab Gender is a full-width field and the grid sits under it.
- Q9 "yes" = 44 px cells with short codes (LG … CE, centre "N"); screen readers hear the full name and the selected state; with no alignment nothing shows to the right; tapping beside the grid does nothing.
- Q10 "yes" = an **Alignment** glossary entry with "Unaligned" as a term to avoid.

Spec checkpoint ("1 - yes, 2 - we should work on them so user sees nice table and not raw text, 3 - leave it as it is."):

- 1 Old alignment text on the Journal tab: "yes" = nothing shows beside the grid.
- 2 Tables in lore: "we should work on them so user sees nice table and not raw text".
- 3 Portrait file in the picker's cache: "leave it as it is".

## Acceptance Criteria

### AC-1: No crop step on Android
**Given** a character on the Journal tab on Android and a non-square picture in the gallery
**When** the player picks it with Upload Art
**Then** no crop screen appears, the picture becomes the portrait, and the fullscreen view shows all of it in its own proportions.

### AC-2: Square thumbnails show the centre
**Given** a character whose portrait is not square
**When** the Journal tab and Home are shown
**Then** each square thumbnail is filled from the centre of the picture, without stretching.

### AC-3: Lore has no stray "#"
**Given** any race in the catalog
**When** its lore sections are built
**Then** no title starts with "#", no section is only "#", and an "Overview" section exists only when the race has text before its first heading. A deeper heading stays inside its section, to be drawn as a sub-heading.

### AC-4: Each lore section once
**Given** the SRD Human, whose description already holds Age, Size and Languages and whose traits repeat them
**When** its lore sections are built
**Then** they are exactly Age, Size, Languages.

### AC-5: No lore text lost
**Given** a race with text before the first heading, or text after a trait inside the description, or a trait its description lacks, or traits and no description
**When** its lore sections are built
**Then** all of that text appears, once.

### AC-6: Lore icons match the title
**Given** lore sections titled Age, Size, Languages, Alignment, Damage Resistance
**When** their icons are chosen
**Then** they are hourglass, body, speech bubble, compass and the default; "age" inside another word does not pick the hourglass.

### AC-7: Lore card on screen
**Given** an SRD Human on the Journal tab
**When** the Lore & Biology card is shown
**Then** it shows Age, Size and Languages once each, no "#" anywhere and no "Overview".

### AC-8: Alignment choice rules
**Given** a stored alignment of "", one of the nine, or any other text
**When** a cell is tapped
**Then** an unselected cell stores its full name (centre: "True Neutral"), the selected cell stores "", and other stored text highlights no cell and is kept until a cell is tapped.

### AC-9: Grid on the Journal tab
**Given** a finished character on the Journal tab
**When** the player uses the alignment grid
**Then** the cells are ordered in rows Good, Neutral, Evil and columns Lawful, Neutral, Chaotic, with no row or column headings; the tapped cell is highlighted with its full name to the right and survives a reload; tapping it again clears both; tapping beside the grid changes nothing. Gender is full width above; there is no alignment text field and no pills.

### AC-10: Grid in character creation
**Given** a draft character on the Details step
**When** the player picks, changes or clears an alignment
**Then** the same grid replaces the text field, Review and Home (once finished) show the choice, and having none does not block Continue.

### AC-11: A value outside the nine
**Given** a character whose stored alignment is other text, such as "Unaligned"
**When** Home, Review and the Journal tab are shown
**Then** Home and Review show the text as today, and the grid has no cell highlighted and nothing to its right.

### AC-12: Accessible and fits every width
**Given** the grid at 320, 393, 768 and 1280 px
**When** it is shown with any selection
**Then** each cell is a button of at least 44 px named by its full alignment with a selected state, and nothing overflows or squeezes.

### AC-13: Grid on Android
**Given** the Android app
**When** the grid is used on the Journal tab and the Details step
**Then** codes and name are not clipped, and tap and tap-again work.

### AC-14: Lore tables are drawn as tables
**Given** an SRD Dragonborn on the Journal tab, at 320, 393, 768 and 1280 px
**When** the Draconic Ancestry section is shown
**Then** it is a table with a header row, every row's columns lined up with the header, no "|" or "---" or "**" on screen, and any part wider than the card is reached by scrolling the table sideways, not the page.

### AC-15: Lore tables on Android
**Given** the same character in the Android app
**When** the Draconic Ancestry section is shown
**Then** the columns line up, no cell text is clipped, and the table scrolls sideways when wider than the card.

## Architecture Constraints

- A pure module `src/rules/alignment.ts` is the only list of the nine values (grid order, full names, codes, tap rule). `ALIGNMENT_OPTIONS` in `JournalTab.tsx` goes.
- One grid component, used by both `JournalTab.tsx` and `DetailsStep.tsx`.
- Lore section bodies are drawn by the shared description component (`src/components/ui/FormattedDescription.tsx`); no second table renderer. A change to its tables also applies to the detail and Wild Shape dialogs.
- Lore sections and their icon names move to a pure module `src/rules/raceLore.ts` that takes a race's description and traits and reads no catalog. The description is the primary text; a trait is appended only when the description has no section of that title.
- The picker runs at quality 1, so Android copies the picked file unchanged.
- `Character.alignment` stays a string. No migration, no storage version change.
- No scraper or catalog data change. No new dependency (F-Droid).
- No new on-screen help text.
- Prototype code is not merged. Reference: variant C on `prototype/alignment-grid` (`a7be93d2`), with its "tap outside to clear" replaced by Q4 and Q9.

## Verification Map

| Criterion or risk | Seam | Oracle and evidence |
| --- | --- | --- |
| AC-1 | Android app | emulator: push a wide picture, pick it, screenshots of picker result and fullscreen view, opened and looked at |
| AC-2 | Web app | seeded non-square portrait; browser check of the two thumbnails and a screenshot |
| AC-3, 4, 5, 6 | `src/rules/raceLore.ts` | unit tests written red first; AC-3 also over every race of the SRD Baseline, and of the live catalog in `npm run check:live` |
| AC-7 | Web app | layout-check scenario on the Journal tab: texts present and absent |
| AC-8 | `src/rules/alignment.ts` | unit tests written red first |
| AC-9, 10, 11, 12 | Web app | layout-check scenarios and an interaction check (select, change, clear, reload, tap beside); `npm run layout:check` |
| AC-13 | Android app | `npm run layout:android` with `ONLY` on the Journal and Details scenarios; screenshots opened |
| AC-14 | Web app | layout-check scenario on a Dragonborn's Journal tab: column left edges equal across rows, no pipe text; screenshot opened |
| AC-15 | Android app | `npm run layout:android` on that scenario; screenshot opened |
| table change in dialogs | Web app | screenshot of one dialog with a table, before and after |
| all | repo | `npm run check:all`; `npm run layout:check -- --integrated` at 320 |

## Out of Scope

- Cropping, rotating or editing pictures; moving the portrait out of the picker's cache.
- Subrace lore on the Journal tab.
- Changing the Home alignment badge or the Review row.
- Alignment of beasts or any catalog record.

