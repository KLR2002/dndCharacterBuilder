# Spec: Cast and Concentration

**Status:** done (12 tickets in `issues/`)

Decided with the user on 2026-12-20, in a grilling session. Base: `origin/master` at `60e6f443`. Branch: `feat/spell-casting`.

## Problem

Casting a spell takes several separate steps: the player ticks a slot by hand, rolls in the dice tray and remembers alone what they are concentrating on. The outcome: one **Cast** on the sheet spends the cost and makes the Rolls, and the app keeps track of **Concentration** and asks for the **Concentration Save** when damage comes in.

A related bug: after an in-app catalog sync, every condition is listed twice.

## Decisions (verbatim)

Each "yes" accepted the recommendation under the question.

| Question | The user's words |
| --- | --- |
| Scope (idea 1 Cast, idea 2 Concentration) | "ok we can work on 1 and 2" |
| R1 Q1 Cast on the Spells and Actions tabs, one cast sheet | "1 - yes" |
| R1 Q2 Cast also rolls; dice come from the scraper (catalog format 19) | "2 - b" |
| R1 Q3 class, pact, Mystic Arcanum, Innate Magic and cantrips; no Ki, no Metamagic. Q4 slot choice and upcasting. Q5 greyed out with a reason, no override. Q6 no separate undo. Q7 one saved concentration record. Q8 ask before replacing it | "3 - yes, 4 - yes, 5 - yes, 6 - yes, 7 - yes, 8 - yes" |
| R1 Q9 damage brings up a Constitution save, DC 10 or half; fail ends, with Keep | "9 - yes, but only if applied damage is more than 1, some people like to tick off their hp one by one. If player actually get 1 dmg, they can always remove concentration manually" |
| R1 Q10 ends at HP 0, on Incapacitated or a condition with it, on a Long Rest, by hand | "10 - yes" |
| R1 Q11 where it shows | "i thing showing it in active conditions as it is now is enough" |
| R1 Q12 no duration tracking | "12 - yes" |
| Extra request | "i noticed that some conditions in list in app are doubled like blinded or concetration - could you look into that?" |
| R2 Q1 Concentration stays in the picker, shows as "Concentration (Bless)", can be picked with no spell. Q2 temp HP counts; 0 HP ends with no prompt. Q3 what Cast rolls. Q4 spellcasting modifier where the text says so. Q5 upcast and cantrip scaling from source data; one dart or ray per roll. Q6 no ritual casting. Q7 only 2014 conditions, each name once. Q8 Cast only on castable spells. Q9 healing is not applied | "1 - yes, 2 - yes, 3 - yes, 4 - yes, 5 - yes, 6 - yes, 7 - yes, 8 - yes, 9 - yes" |
| R3 Q1 cast sheet skipped when there is nothing to choose; hold for Advantage or Disadvantage. Q2 one Roll per set of dice | "1 - yes, 2 - yes" |
| R3 Q3 casting rules the app enforces | "actually you can block while wild shape, it's simple rule. blocking while incapacitated is scope of conditions feature, so we ignore it for now. We dont care about components." |
| R3 Q4 the save uses the whole hit (beast damage plus leftover); the form reverting does not end concentration | "by damage amount you mean of course damage to beast + eventual lefover to druid right?" (confirmed: yes) |
| R3 Q5 old catalogs do not roll until re-synced. Q6 ADR 0028 | "5 - yes, 6 - yes" |
| R4 Q1 Cast blocked in Wild Shape, except druid level 18 (Beast Spells) | "1 - yes" |

### Derived by the main session, accepted with `/to-tickets`

1. **Beast Spells covers druid spells only**, as the SRD words it. A level 18 druid still cannot cast a racial or feat spell in beast form.
2. **A leveled class spell may spend either a spell slot or a pact slot** (the multiclass rule).
3. **The Actions tab keeps its roll badges**, which roll without spending, and gets a Cast button beside them. Where a spell has dice, the badge shows them instead of "Cantrip scaling" or "Spell attack".
4. **At-will invocation spells get Cast** and cost nothing.
5. **When the cast sheet is skipped**, a save spell's DC and ability appear in the Roll's label.
6. **Only damage, healing and temporary HP dice are rolled.** Sleep's 5d8 and Bless's d4 are not.
7. **Setting HP to 0** ends concentration. Setting HP to a lower number is not damage and asks for no save.

## Acceptance Criteria

### Catalog data

### AC-1: Spell dice from the source
**Given** raw spell records with damage, healing or temporary HP dice
**When** the scraper builds the catalog
**Then** each such spell carries structured Rolls: the base dice, the damage type where the source names one, the increase per slot level (including every-other-level steps), the cantrip dice by character level, and whether the spellcasting modifier is added.
**Then** the prose that describes scaling adds no extra Roll, identical dice of the same type appear once, and a spell with none of these dice carries no Rolls.

### AC-2: The SRD Baseline carries the same data
**Given** `src/data/spells.json`
**When** it is enriched
**Then** the SRD spells carry the fields of AC-1 and nothing else in the file changes.

### AC-3: Conditions once
**Given** the mirror's condition list, with 2014 and 2024 records
**When** the scraper builds it
**Then** only the 2014 records remain, and 2024-only ones (Bloodied) are dropped.
**Given** a synced catalog that still holds both copies
**When** the conditions are listed
**Then** each name appears once, as the 2014 record.

### Cast

### AC-4a: What a class spell can spend
**Given** a castable leveled class spell
**When** its cast offer is asked for
**Then** it lists each level at or above the spell's level with a free slot (spell or pact), lowest first as the default. A spell with no "At Higher Levels" text lists only the first of those, so Cast spends that slot at once (changed after device testing: Identify opened a sheet with 1st, 2nd and 3rd).
**Given** a cantrip, **Then** it costs nothing.

### AC-4b: Spells that cost no slot
**Given** an at-will spell, **Then** it costs nothing.
**Given** a Mystic Arcanum or an Innate Magic spell, **Then** it costs its own use, at the level that use gives.

### AC-5: Nothing left
**Given** no free slot or use that fits
**When** the offer is asked for
**Then** Cast is blocked with one line saying why, for example "No 3rd-level or higher slots".

### AC-6: Wild Shape
**Given** an Active Wild Shape
**When** any cast offer is asked for
**Then** it is blocked with "Can't cast in Wild Shape".
**Given** a druid of level 18 or higher and one of their druid spells, **Then** it is not blocked.

### AC-7: Casting spends once
**Given** an allowed offer and a chosen level
**When** Cast runs
**Then** exactly that one slot or use is spent, and the existing ticks show it and can be unticked.

### AC-8: Rolled dice
**Given** a spell with Rolls, cast at a level by a character of a level
**When** Cast runs
**Then** each set of dice is its own Roll in the Roll Log, upcast to the chosen level, scaled by character level for a cantrip, with the owner's spellcasting modifier where marked. Extra darts, rays or targets add no Roll.

### AC-9: Attacks, saves and healing
**Given** an attack spell, **When** Cast runs, **Then** the attack is rolled with the damage, in the chosen Advantage mode, and a natural 20 doubles the damage dice.
**Given** a save spell, **Then** its DC and saving throw ability are shown with the damage.
**Given** a healing spell, **Then** the healing is rolled and no HP changes.

### AC-10: A catalog without Rolls
**Given** a synced catalog of format 18
**When** a synced spell is cast
**Then** it spends the cost and rolls nothing but its spell attack. The existing out-of-date notice shows.

### Concentration

### AC-11: Cast starts it
**Given** no concentration
**When** a concentration spell is cast
**Then** the Character records the spell, its Spell Owner and the level it was cast at.

### AC-12: Replacing it
**Given** concentration on a spell or a hand-picked one
**When** another concentration spell is cast
**Then** the player is asked first ("Stop concentrating on Bless?"). Confirm casts and replaces; cancel spends nothing, rolls nothing and keeps the old record.

### AC-13: By hand, and in the conditions
**Given** the conditions picker
**When** Concentration is chosen
**Then** concentration starts with no spell. Active conditions show "Concentration" or "Concentration (Bless)", and removing it there or in the picker ends it.

### AC-14: Asking for a save
**Given** concentration
**When** 2 or more damage is applied at once, through any HP control, even if temp HP absorbs it
**Then** a Concentration Save prompt shows DC max(10, floor(damage / 2)) from the whole hit, including a Wild Shape's damage plus leftover.
**Given** 1 damage, healing, temp HP or setting HP above 0, **Then** no prompt.

### AC-15: Making the save
**Given** the prompt
**When** the player rolls
**Then** a Constitution save with the sheet's bonus is rolled, with Advantage or Disadvantage on hold. A total at or above the DC keeps concentration. A lower total ends it, with **Keep** to restore it.

### AC-16: Ending on its own
**Given** concentration
**When** the character's HP reaches 0, Incapacitated, Paralyzed, Petrified, Stunned or Unconscious is added, or a Long Rest is taken
**Then** it ends, with no prompt.
**When** a Short Rest is taken, or a beast form ends with the character above 0 HP
**Then** it stays.

### AC-17: Saved with the Character
**Given** concentration
**When** the app restarts, or the Character goes through a Character Export and import
**Then** it is unchanged.
**Given** an older save with "Concentration" in its conditions
**When** it loads
**Then** it has concentration with no spell, listed once.

### Screens

### AC-18a: Cast on class spells
**Given** the Spells tab
**Then** Cast is on prepared, known, always-prepared and cantrip rows, and not on unprepared, Ritual Book or Ki rows.

### AC-18b: Cast on other spells
**Given** the Spells tab
**Then** Cast is also on Mystic Arcanum, Innate Magic and at-will entries.

### AC-18c: Cast on the Actions tab
**Given** the Actions tab
**Then** the rows of castable spells have Cast, opening the same cast sheet, beside the roll badges, which still spend nothing and show the spell's dice where it has Rolls.

### AC-19a: The cast sheet
**Given** a spell with more than one allowed level
**When** Cast is tapped
**Then** a sheet shows the levels, the save DC if any, and one Cast button.
**Given** nothing to choose, **Then** no sheet opens and Cast runs at once.
**Then** rows and sheet fit at 320, 393, 768 and 1280 and on Android.

### AC-19b: Seeing and steering the Rolls
**Given** a spell with Rolls
**Then** the sheet shows what will be rolled at the chosen level, and holding Cast (in the sheet, or on the row when no sheet opens) offers Advantage or Disadvantage for an attack.

### AC-19c: The save prompt fits
**Then** the Concentration Save prompt fits at 320, 393, 768 and 1280 and on Android.

## Architecture Constraints

- **Pure rules:** the cast offer and its result are one module under `src/rules/`, concentration another. No React, no storage. Screens only render their answers.
- **Reuse:** slot, pact, arcanum and innate spending in `characterSpells.ts`; Rolls through `dice.ts` and the `rollAndPublish` seam; HP changes through `hitPointPatch`.
- **One damage rule:** every HP control gets the save prompt and the 0 HP ending from the same function.
- **Data, not tables:** Rolls are an optional field on the spell record, produced by the scraper (ADR 0028). Text the scraper cannot parse gets a reviewed override in `dnd5eToolsScrap/src/overrides/`. No spell is named in `src/`.
- **SRD rules in code:** Beast Spells and the incapacitating conditions live in named modules.
- **Character data:** one new optional field for concentration. "Concentration" is no longer stored in `conditions`; `migrateCharacter` moves it. The Character Export format number stays 1.
- **Catalog format:** `REQUIRED_CATALOG_FORMAT` becomes 19.
- **SRD Baseline:** `src/data/spells.json` changes only through the enrichment step.
- **No new dependencies.** UI copy is essential mechanics only.
- **Docs:** `GLOSSARY.md` has Cast, Concentration and Concentration Save; ADR 0028.

## Verification Map

| Criterion | Seam | Oracle and evidence |
| --- | --- | --- |
| AC-1, 3 (scraper half) | the spell and condition scrapers | Scraper tests on invented raw records; `npm run check:live` |
| AC-2 | the enrichment step | A test on the tracked file, and a diff showing only the new fields |
| AC-3 (app half) | the Compendium's condition listing | A test with a catalog holding both copies |
| AC-4a to 10 | the cast rules module | Table-driven tests with `makeChar()` and a fixed random source |
| AC-11, 12, 14, 16 | the concentration rules module with `hitPointPatch` and the rest rules | Table-driven tests, including temp HP, Wild Shape carry-over and 1 damage |
| AC-13, 17 | `migrateCharacter`, the export build and parse | Round-trip and legacy fixtures |
| AC-15, 18a to 19c | the sheet screens | `npm run layout:check` with `ONLY` at all four widths, screenshots opened; `npm run layout:android` with `ONLY`; a browser run of cast, concentrate, take damage |
| All | the integrated tree | `npm run check:all`, `npm run check:live`, the full `npm run layout:check` |

## Out of Scope

Ki spells, Metamagic, ritual casting, durations, components, blocking Cast while incapacitated, conditions changing Rolls, applying healing to HP, rolling extra darts or rays, spending slots on feat-granted spells, repeating an ongoing spell's attack through Cast (the Actions badge and dice tray do that), automatic Advantage from features such as War Caster, action-economy limits.

## Open Risks

- **Wrong or odd dice for some spells:** the source tags every mention of dice, so a spell such as Hex rolls its d6 at cast time although it applies on later hits. Owner: the scraper ticket lists the spells with more than one set of dice for review, and fixes wrong ones by override.
- **Re-sync:** synced users get no dice until they sync again. Accepted.
