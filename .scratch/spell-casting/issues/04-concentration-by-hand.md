# 04: Concentration is a saved record

**Status:** done
**Landed:** merged; check:all exit 0 on the ticket branch with 01 and 02, scoped layout at 320 and 1280 and a browser run passed; typecheck baseline re-recorded (counts only); the picker tick is checked by eye only

Spec: `.scratch/spell-casting/spec.md`

## What to build

Concentration becomes its own optional Character field instead of a plain string among the conditions. The player still picks it from the conditions picker and sees it among the active conditions; it can also name a spell (shown as "Concentration (Bless)"), its Spell Owner and the level it was cast at. Old saves move over, and it travels in a Character Export.

## Owns

- AC-13: By hand, and in the conditions
- AC-17: Saved with the Character

## Acceptance Criteria

- [x] AC-13: choosing Concentration in the picker starts it with no spell; active conditions show "Concentration" or "Concentration (Name)"; removing it there or in the picker ends it.
- [x] AC-17: it survives a restart and a Character Export round trip; an older save with "Concentration" in its conditions loads with concentration and no spell, listed once.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-13 | the concentration rules module and the Stats tab | Red-green rules tests; a browser run; scoped `layout:check`. Mutation check for each wired callback. |
| AC-17 | `migrateCharacter`, the export build and parse | Red-green round trip and legacy fixtures. |

## Constraints

- Rules in their own module under `src/rules/`, no React or storage.
- "Concentration" is never stored in `conditions` after this.
- The Character Export format number stays 1.
- `GLOSSARY.md` already defines Concentration.

## Blocked by

None
