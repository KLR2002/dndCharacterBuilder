# 09: "Export & import" section in Options

**Status:** done
**Landed:** merged into feat/character-export. Layout scenarios green at 320, 393, 768, 1280 (web); native 360 screenshot shows the card and its three buttons. Browser run at 320: Export (2 characters, 1 folder), a non-export file refused with its reason, Cancel changes nothing, Add (1 new, 0 updated, 1 unchanged), Replace (dialog names what it removes), Undo import (restored the pre-Replace state, button disappeared). Missing-books notice not exercised in the browser (covered by unit tests).

Spec: `.scratch/character-export/spec.md`

## What to build

Options gets an "Export & import" section with **Export**, **Import** and, only while a backup exists, **Undo import**. Export is disabled when there are no characters and no folders. Picking a file runs the import flow: a refused file shows its reason and changes nothing; a valid file opens one dialog with the plan's counts (what Replace removes, and for Add the new / updated / unchanged characters and folders) and the buttons **Replace**, **Add**, **Cancel** (Cancel changes nothing). Confirming runs the import (ticket 06) and shows one notice naming the missing books when there are any. **Undo import** asks first ("Changes made since the import on <date> will be lost."), then restores. The section works on web and Android through the transport service (tickets 07, 08) and fits at 320, 393, 768 and 1280.

## Owns

- AC-13: Options section
- AC-15: Import flow

## Acceptance Criteria

- [x] AC-13: the section, its buttons and their states as above; Undo import only with a backup; the Undo confirmation text; no layout violation at the four widths.
- [x] AC-15: dialog counts and buttons; Cancel changes nothing; Replace and Add run; the missing-books notice; a refused file shows its reason.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-13 | Options screen | New `scripts/lib/scenarios.mjs` scenarios (empty app, app with data, app with a backup); `ONLY=<scenario names> npm run layout:check` at 320, 393, 768, 1280, screenshots opened and read. Red before the change (the section does not exist). |
| AC-15 | Options screen | A browser run of the whole flow per `docs/agents/driving-the-app.md`: export, change the data, import with Add, then with Replace, then Undo; report each dialog's counts and the result. |

## Constraints

- UI copy: essential mechanics only (`CODING_STANDARDS.md` section 8). No explanatory notes beyond the Undo warning and the counts. Use the `ui-discipline` skill.
- Layout rules: `CODING_STANDARDS.md` section 7. A wide-screen check is part of the criterion (wide screens are a target).
- Run layout checks scoped (`ONLY=...`, one width at a time while iterating); the main session runs the full suite once at the gate.
- Use the shared modal shell `src/components/ui/Modal.tsx` for the dialog.
- Stop any server the run started before reporting.

## Blocked by

06, 07, 08
