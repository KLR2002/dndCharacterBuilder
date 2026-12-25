# Spec: Conditions that affect rolls

**Status:** ready-for-agent (10 tickets in `issues/`)

Decided with the user on 2026-12-25, in a grilling session. Base: `origin/master` at `ff4af3d2`. Branch: `feat/condition-effects`.

## Problem

Active conditions are only badges: a Poisoned character still taps a plain d20, a Grappled one still shows its full speed, and Exhaustion can only be on or off although a Long Rest already lowers it level by level. The player has to remember every effect at the table. The outcome: the sheet applies the 2014 conditions to the character's own rolls, saves, speed, hit point maximum and Cast, and shows why.

## Decisions (verbatim)

Each "yes" accepted the recommendation under the question.

| Question | The user's words |
| --- | --- |
| Scope (idea 3 of the feature list) | "now let's work on point 3 of todo features (conditions that affect rolls)" |
| R1 Q1 a tap rolls with the Condition Mode; long-press overrides; Poisoned, Prone, Blinded, Restrained, Invisible, Exhaustion; also in Wild Shape | "1 - yes" |
| R1 Q2 Frightened applies always; Blinded's sight checks and Charmed get nothing | "2 - a." |
| R1 Q3 arrow marker on the badge, the cause on the roll card | "3 - yes" |
| R1 Q4 Exhaustion 1–6 picker, 2014 table, level 6 shown only | "4 - yes" |
| R1 Q5 Strength and Dexterity saves read "Fails" while Paralyzed, Stunned, Unconscious or Petrified; a tap logs a fail with no dice | "5 - yes" |
| R1 Q6 Grappled and Restrained set every speed to 0; Exhaustion 2 halves, 5 sets 0; the speed detail names the cause | "6 - yes" |
| R1 Q7 Incapacitated and the conditions that include it block Cast, the reason names the condition; roll badges stay rollable | "7 -yes" |
| R2 Q8 Exhaustion 4: current HP drops to the halved max; not restored when the level drops. Q9 stepper on the row, badge × clears it, old "Exhaustion" is level 1. Q10 initiative is a Dexterity check. Q11 "Fails" badges have no roll sheet. Q12 beast speeds in Wild Shape follow the conditions. Q13 Unconscious does not add Prone; Surprised gets nothing. Q14 the Concentration Save prompt uses the Constitution save's Condition Mode and shows the marker | "8 - yes, 9 - yes, 10 - yes, 11 - yes, 12 - yes, 13 - yes, 14 - yes" |
| R3 Q15 the long-press sheet rolls exactly what each button says. Q16 the card lists every contributing condition, none when they cancel | "yes to both" |

### Derived by the main session, to accept with this spec

1. **A Long Rest at Exhaustion 4 heals to the full maximum.** The rest lowers the level to 3 first, so the hit point maximum is no longer halved when current HP is set to it.
2. **Halving rounds down**, as every halving in the 2014 rules does: speed 25 ft becomes 12 ft, hit point maximum 31 becomes 15.
3. **A Cast blocked by both Wild Shape and an incapacitating condition names the condition.**

## Acceptance Criteria

The **Condition Mode** table (2014, the Character's own rolls). A cell lists the conditions that give it; Exhaustion counts from the level shown.

| Roll | Disadvantage | Advantage |
| --- | --- | --- |
| Attack (weapon, unarmed, off-hand, spell attack) | Blinded, Frightened, Poisoned, Prone, Restrained, Exhaustion 3 | Invisible |
| Ability check (checks, skills, initiative) | Frightened, Poisoned, Exhaustion 1 | — |
| Dexterity save | Restrained, Exhaustion 3 | — |
| Any other save | Exhaustion 3 | — |

Charmed, Deafened, Grappled, Incapacitated, Surprised and Concentration give no Condition Mode.

### AC-1: Condition Mode per Roll

**Given** a Character with Restrained and Poisoned
**When** the Condition Mode is asked for an attack, a Strength check, a Dexterity save and a Wisdom save
**Then** the attack has disadvantage (causes Poisoned, Restrained), the Strength check disadvantage (Poisoned), the Dexterity save disadvantage (Restrained) and the Wisdom save none, as the table says.

### AC-2: Advantage and disadvantage cancel

**Given** a Character with Invisible and Poisoned
**When** the Condition Mode is asked for an attack
**Then** it is a plain Roll with no causes.

### AC-3: Exhaustion counts by level

**Given** a Character with "Exhaustion 1", another with "Exhaustion" (no number), another with "Exhaustion 3"
**When** the Condition Mode is asked for an ability check, an attack and a Constitution save
**Then** both level-1 Characters have disadvantage on ability checks only, with the cause "Exhaustion 1"; the level-3 Character has disadvantage on all three, with the cause "Exhaustion 3".

### AC-4: Automatic Failure

**Given** a Character with any one of Paralyzed, Petrified, Stunned or Unconscious
**When** its saves are read
**Then** Strength and Dexterity saves are an Automatic Failure naming that condition, and Constitution, Intelligence, Wisdom and Charisma saves are not.

### AC-5: A tap rolls with the Condition Mode and names the causes

**Given** a Character with Poisoned and "Exhaustion 1" on the Stats tab
**When** the player taps the Strength check badge
**Then** the Roll keeps the lower of two d20s and the roll card's source reads "Strength check · Poisoned, Exhaustion 1".

The same holds for every skill badge, the initiative badge, every save badge (by its ability's row in the table) and every to-hit badge on the Actions tab (unarmed, weapon, off-hand, spell attack). Damage badges are not d20 Rolls and are unaffected.

### AC-6: The roll sheet overrides the Condition Mode

**Given** the Character of AC-5
**When** the player long-presses the Strength check badge and picks Roll
**Then** a single d20 is rolled and the card's source reads "Strength check" with no cause. Disadvantage and Advantage in the sheet likewise roll exactly that mode, with no cause.

### AC-7: The badge marker

**Given** a Character with Poisoned on the Stats tab
**When** the tab renders
**Then** every ability check, skill and initiative badge shows a down-arrow marker beside its bonus, and its accessibility label also says "disadvantage"; save badges show none. With Invisible, the Actions tab's to-hit badges show an up-arrow ("advantage"). With Invisible and Poisoned together, the to-hit badges show no marker.

### AC-8: "Fails" save badges

**Given** a Stunned Character on the Stats tab
**When** the player taps the Dexterity save badge
**Then** the badge reads "Fails" instead of its bonus, no dice are rolled, and the Roll Log gets an entry "Dexterity save · Stunned" that reads as a failure. A long-press opens no roll sheet, and the badge offers no advantage or disadvantage accessibility actions. The Constitution save badge rolls as usual.

### AC-9: Cast spell attacks use the attack Condition Mode

**Given** a Prone Character with a cantrip that makes a spell attack (Fire Bolt)
**When** the player taps Cast
**Then** the spell attack Roll has disadvantage and the card's source ends "· Prone". Holding Cast for the roll sheet overrides it as in AC-6. A spell that only asks for a saving throw is unaffected.

### AC-10: Concentration Save prompt

**Given** a concentrating Character at "Exhaustion 3" whose Concentration Save prompt is open
**When** the player presses Roll
**Then** the Constitution save has disadvantage, the Roll button showed the down-arrow marker, and the card's source reads "Concentration Save · DC 10 · Exhaustion 3" (plus " · Concentration ends" on a failure, as today).

### AC-11: Exhaustion stepper

**Given** a Character with no Exhaustion, with the conditions picker open
**When** the player presses + on the Exhaustion row twice, then − twice
**Then** the row reads level 1, then 2 and shows active, and the active-conditions badge reads "Exhaustion 2"; the first − lowers it to 1 and the second removes Exhaustion (the row reads 0). − does nothing at 0 and + stops at 6. A saved plain "Exhaustion" shows as level 1. The badge's × removes Exhaustion at any level.

### AC-12: Exhaustion halves the hit point maximum

**Given** a Character with hit point maximum 31, current HP 28 and temp HP 5
**When** its Exhaustion is set to 4
**Then** the maximum reads 15, current HP becomes 15 and temp HP stays 5. Setting the level back to 3 restores the maximum to 31 and leaves current HP at 15. Every place the sheet shows the maximum agrees.

### AC-13: Long Rest at Exhaustion 4

**Given** a Character at "Exhaustion 4" with hit point maximum 31 (halved to 15)
**When** the player takes a Long Rest
**Then** Exhaustion becomes 3 and current HP becomes 31.

### AC-14: Speed

**Given** a Character with walk 30 ft and swim 30 ft
**When** it becomes Grappled (or Restrained), or reaches Exhaustion 5
**Then** every speed it has reads 0 ft and the speed detail names the cause; at Exhaustion 2 or 3 every speed is halved (30 → 15, 25 → 12) with "Exhaustion 2" (or 3) in the detail. Exhaustion 6 changes nothing more than level 5 does.

### AC-15: Wild Shape speed

**Given** a Character in Wild Shape as a beast with walk 40 ft
**When** it is Grappled, or at Exhaustion 2
**Then** the beast's speeds shown on the sheet read 0 ft, or are halved to 20 ft, by the same rules as AC-14.

### AC-16: Incapacitated blocks Cast on the Spells tab

**Given** a Character with Stunned (or Incapacitated, Paralyzed, Petrified, Unconscious) and free spell slots
**When** the Spells tab renders
**Then** every Cast is blocked with the reason naming the condition ("Stunned"), including cantrips, Mystic Arcanum and Innate Magic; the roll badges elsewhere stay rollable. With Wild Shape and Stunned together, the reason is "Stunned".

### AC-17: Incapacitated blocks Cast on the Actions tab

**Given** the Character of AC-16
**When** the Actions tab renders
**Then** every spell row's Cast is blocked with the same reason, while its to-hit and damage badges still roll.

## Architecture Constraints

- **One rules module owns the condition rules:** a new `src/rules/conditionEffects.ts` holds the 2014 table above, the Exhaustion Level reading and writing, Automatic Failure, the speed effect, the hit point effect and the incapacitating block. Every reader (roll badges, Cast, the Concentration Save, speed, hit point maximum, the conditions picker) asks it; no component or other module matches condition names itself. `concentration.ts`'s list of incapacitating conditions reads from it too.
- **SRD rules in code:** the table is SRD 5.1 rules text, which ADR 0014 allows in a named module. Nothing comes from a non-SRD book, and the catalog is not changed (no catalog format bump).
- **No save-format change:** conditions stay `Character.conditions: string[]`, and Exhaustion stays the string "Exhaustion N" that `applyLongRest` already parses; plain "Exhaustion" is level 1. Names match case-insensitively.
- **One hit point maximum:** the halving happens inside the one maximum computation the Evaluated Character uses (`maxHp` / `evaluateCharacter`), so all its readers agree, including a manual maximum override.
- **One speed computation:** the speed effect is applied in `characterSpeeds` (the Evaluated Character's `speeds`), with a detail entry naming the cause.
- **One roll seam:** Rolls still publish through the Roll Log's `rollAndPublish`; `RollBadge` stays the one roll badge and gets the Condition Mode from its caller. The long-press sheet (`RollModeSheet`) is unchanged.
- **UI copy:** the marker is an arrow; no explanatory text on the sheet.

## Verification Map

| Criterion or risk | Seam | Oracle and evidence |
| --- | --- | --- |
| AC-1, AC-2, AC-3 | `conditionEffects` Condition Mode | Unit test against the table, written from this spec, not the code. `npm run check:all`. |
| AC-4 | `conditionEffects` Automatic Failure | Unit test over all six abilities for each of the four conditions. |
| AC-5, AC-6 | `pressRollBadge` (`actionRolls.ts`) with the Condition Mode | Unit test with a seeded random source: two d20s kept low, the source with causes; an explicit sheet mode names none. Browser scenario: Poisoned Character, tap a check, the card reads the causes. |
| AC-7 | Stats and Actions tabs | `npm run layout:check` scenarios (Poisoned Stats tab, Invisible Actions tab, both cancel) with expected marker labels; screenshots opened. `npm run layout:android` scoped to them, since the marker is new drawing. |
| AC-8 | Stats tab save badge and the Roll Log | Unit test on the dice-less failure entry; layout scenario with a Stunned Character: "Fails" on Strength and Dexterity, the card after a tap, no sheet on long-press. |
| AC-9 | the cast flow (`useCastFlow` / `castSpellRolls`) | Unit test: a spell attack cast with Prone rolls with disadvantage and the cause; a save spell has no d20. |
| AC-10 | `concentrationSaveRollEntry` / `rollConcentrationSave` | Unit test at Exhaustion 3; layout scenario "Stats concentration save" extended with the marker. |
| AC-11 | `conditionEffects` Exhaustion writer and the conditions picker | Unit test on the patch (+, −, cap at 6, plain "Exhaustion"); layout scenario of the picker row and the badge, at 320 and 1280; Android scoped run. |
| AC-12 | Evaluated Character hit points and the Exhaustion patch | Unit test with the numbers above, including a maximum override. |
| AC-13 | `applyLongRest` | Unit test: level 4 → 3, current HP the full maximum. |
| AC-14 | `characterSpeeds` | Unit test for Grappled, Restrained, Exhaustion 2, 3, 5 and 6, with walk 30 and 25 and a swim speed; the detail entry. |
| AC-15 | the Wild Shape card's beast speeds | Unit test on the beast speed reading under Grappled and Exhaustion 2. |
| AC-16 | the Spells tab cast offers (`spellPage`) | Unit test: every offer blocked with "Stunned", Wild Shape plus Stunned names "Stunned". Layout scenario of a Stunned caster's Spells tab. |
| AC-17 | the Tactical Action Ledger's `castable` (`tacticalActions`) | Unit test: spell rows blocked, badges still present. |
| Risk: a tab or modal still reads a raw condition name | `checks/` guard | A guard test that only `conditionEffects.ts` and `concentration.ts` match condition names in `src/`, like `proficiencyReadersGuard`. |
| Gate | whole branch | `npm run check:all`, `npm run check:live`, full `npm run layout:check` and `-- --integrated`. |

## Out of Scope

- The 2024 Exhaustion rule and any 2024 condition text (the catalog keeps the 2014 records; the app is a 2014 ruleset).
- Effects on rolls made against the Character (attackers' advantage on a Prone, Paralyzed or Restrained target), automatic critical hits, and Petrified's damage resistance.
- Blinded's failed checks that need sight, Charmed, Deafened, Frightened's movement limit, Surprised.
- Adding Prone by itself when the Character becomes Unconscious, or any other knock-on condition.
- Death at Exhaustion 6 (only shown), and death saving throws (ticked by hand, not rolled).
- Features that grant advantage or immunity (Reckless Attack, Danger Sense, a poison immunity): the player simply does not add an ignored condition.
- Halving a beast form's own hit point maximum at Exhaustion 4.

## Open Risks

- **A dice-less Roll Log entry:** AC-8 logs a failure without a Roll, and the Roll Log entry today always carries one. The ticket that owns AC-8 decides the entry shape; owner: the main session at `/to-tickets`.
