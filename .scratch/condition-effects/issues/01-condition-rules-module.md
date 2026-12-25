# 01: Condition rules module

**Status:** done
**Landed:** a05da0ab; final tree 1526c2e0 passed check:all, check:live, layout:check (SRD and --integrated); review repair merged in 1526c2e0

Spec: `.scratch/condition-effects/spec.md`

## What to build

One rules module that owns the 2014 condition rules, with no UI yet. Asked for a kind of Roll (attack, ability check including skills and initiative, or one ability's save), it returns the **Condition Mode** (advantage, disadvantage or none) and the list of causes, from the table in the spec; advantage and disadvantage from different conditions cancel to a plain Roll with no causes. It also answers **Automatic Failure** for a saving throw, and reads and writes the **Exhaustion Level** (the saved form "Exhaustion N", plain "Exhaustion" counting as level 1, names matched case-insensitively). The list of incapacitating conditions in `concentration.ts` reads from this module instead of keeping its own.

## Owns

- AC-1: Condition Mode per Roll
- AC-2: Advantage and disadvantage cancel
- AC-3: Exhaustion counts by level
- AC-4: Automatic Failure

## Acceptance Criteria

- [x] AC-1: Restrained and Poisoned give an attack disadvantage (causes Poisoned, Restrained), a Strength check disadvantage (Poisoned), a Dexterity save disadvantage (Restrained) and a Wisdom save none.
- [x] AC-2: Invisible and Poisoned give an attack a plain Roll with no causes.
- [x] AC-3: "Exhaustion 1" and plain "Exhaustion" give disadvantage on ability checks only, cause "Exhaustion 1"; "Exhaustion 3" gives disadvantage on checks, attacks and a Constitution save, cause "Exhaustion 3".
- [x] AC-4: for each of Paralyzed, Petrified, Stunned and Unconscious, Strength and Dexterity saves are an Automatic Failure naming that condition, and the other four saves are not.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| AC-1, AC-2, AC-3 | the module's Condition Mode function | Red-green unit tests written from the spec's table, not from the code: every row of the table, the cancelling case, levels 1 and 3. |
| AC-4 | the module's Automatic Failure function | Red-green unit test over all six abilities for each of the four conditions. |
| `concentration.ts` still ends concentration for the same conditions | `conditionToggle` | The existing concentration tests stay green. |

## Constraints

- SRD rules in code (ADR 0014); no catalog change, no save-format change: conditions stay `Character.conditions: string[]`.
- Use the glossary terms Condition Mode, Exhaustion Level, Automatic Failure, Incapacitated.
- This module is the one place that matches condition names for these rules; later tickets call it.
- Out of scope: any UI, speed, hit points, Cast.

## Blocked by

None
