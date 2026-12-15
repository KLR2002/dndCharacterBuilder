# 07: Web transport

**Status:** done
**Landed:** merged into feat/character-export. Browser run (Chromium, Playwright): export downloaded `characters-2026-12-05.json` byte-identical to the input; the chooser returned the file text (77 chars); cancel returned null (a synthetic `cancel` event, not a real dismissal).

Spec: `.scratch/character-export/spec.md`

## What to build

On the web build, Export downloads `characters-YYYY-MM-DD.json` through the browser (a `Blob` and a temporary link), and Import opens the browser's file chooser and returns the chosen file's text. The file-name function (`characters-` plus the local date, `.json`) is shared with the Android transport. The service exposes the same two calls on every platform (save the export text, pick a file's text), so the Options screen does not branch on the platform; this ticket implements the web branch and leaves the native branch to ticket 08 (a placeholder that reports "not supported" is acceptable until then).

## Owns

- AC-16: Web transport

## Acceptance Criteria

- [x] AC-16: Export on the web downloads `characters-YYYY-MM-DD.json` with the export's JSON; Import returns the text of the file the user chose and returns nothing when the chooser is cancelled.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-16 name | the file-name function | Red-green unit test for the date format, including a single-digit month and day. |
| AC-16 browser | the web transport | A browser run per `docs/agents/driving-the-app.md`: call export in the running app, confirm the downloaded file's name and contents, then feed the same file to the chooser and confirm the text comes back. Report what was observed. |

## Constraints

- DOM globals only behind `Platform.OS === "web"` (`CODING_STANDARDS.md` section 6).
- No new dependency.
- Stop any server the run started before reporting.

## Blocked by

None
