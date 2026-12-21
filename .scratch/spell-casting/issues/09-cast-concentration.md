# 09: Casting starts Concentration

**Status:** done
**Landed:** merged; red-green at the replace rules; replace dialog opened on web and Android; the Cancel mutation was caught by a timeout rather than an assertion

Spec: `.scratch/spell-casting/spec.md`

## What to build

Casting a concentration spell records it with its Spell Owner and level. While already concentrating, the player is asked first.

## Owns

- AC-11: Cast starts it
- AC-12: Replacing it

## Acceptance Criteria

- [x] AC-11: the Character records the spell, its owner and the level it was cast at.
- [x] AC-12: "Stop concentrating on Bless?" (or without a name for a hand-picked one); confirm casts and replaces; cancel spends nothing, rolls nothing and keeps the old record.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-11 | the cast rules module | Red-green test. |
| AC-12 | the cast rules module and the sheet | Red-green test; browser run; mutation check on confirm and cancel. |

## Constraints

- Use the concentration module of ticket 04; no second record.

## Blocked by

04, 08
