import type { D20Mode } from "./dice.ts";
import type { AbilityKey, Character } from "../types/character.ts";

/** A roll the Condition Mode is asked for: an attack, an ability check (skills and initiative too), or one ability's save. */
export type RollKind = { kind: "attack" } | { kind: "check" } | { kind: "save"; ability: AbilityKey };

export type ConditionMode = { mode: D20Mode; causes: string[] };

const EXHAUSTION = "Exhaustion";
const EXHAUSTION_PATTERN = /^exhaustion(?:\s+(\d+))?$/i;
export const MAX_EXHAUSTION = 6;

/** A rule that applies while the Character has the named condition. Exhaustion applies from its `from` level up. */
type Rule = { condition: string; from?: number };

type RollClass = "attack" | "check" | "dexSave" | "otherSave";

/** The 2014 Condition Mode table, in the order a cause is listed. */
const DISADVANTAGE: Record<RollClass, Rule[]> = {
  attack: [
    { condition: "Blinded" },
    { condition: "Frightened" },
    { condition: "Poisoned" },
    { condition: "Prone" },
    { condition: "Restrained" },
    { condition: EXHAUSTION, from: 3 },
  ],
  check: [{ condition: "Frightened" }, { condition: "Poisoned" }, { condition: EXHAUSTION, from: 1 }],
  dexSave: [{ condition: "Restrained" }, { condition: EXHAUSTION, from: 3 }],
  otherSave: [{ condition: EXHAUSTION, from: 3 }],
};

const ADVANTAGE: Record<RollClass, Rule[]> = {
  attack: [{ condition: "Invisible" }],
  check: [],
  dexSave: [],
  otherSave: [],
};

/** Conditions under which a Character takes no actions or reactions (SRD). */
export const INCAPACITATING_CONDITIONS = ["Incapacitated", "Paralyzed", "Petrified", "Stunned", "Unconscious"];

/** The conditions that make a Strength or Dexterity save fail without a Roll (SRD). */
const AUTOMATIC_FAILURE_CONDITIONS = ["Paralyzed", "Petrified", "Stunned", "Unconscious"];

const rollClass = (roll: RollKind): RollClass => {
  if (roll.kind === "attack" || roll.kind === "check") return roll.kind;
  return roll.ability === "dex" ? "dexSave" : "otherSave";
};

/** The level an Exhaustion entry stands for, or null for any other condition. Matches `applyLongRest`'s reading. */
const exhaustionLevelOf = (name: string): number | null => {
  const match = name.match(EXHAUSTION_PATTERN);
  if (!match) return null;
  return match[1] ? parseInt(match[1], 10) : 1;
};

/** Whether a name is an Exhaustion entry at any level, plain "Exhaustion" included. */
export function isExhaustionName(name: string): boolean {
  return exhaustionLevelOf(name) !== null;
}

/** The text a condition badge shows: an Exhaustion entry reads with its level, so a plain one reads "Exhaustion 1". */
export function conditionLabel(name: string): string {
  const level = exhaustionLevelOf(name);
  return level === null ? name : `${EXHAUSTION} ${level}`;
}

/** The name a condition's detail is looked up by: every Exhaustion entry is the "Exhaustion" condition. */
export function conditionRecordName(name: string): string {
  return isExhaustionName(name) ? EXHAUSTION : name;
}

/** The Exhaustion Level the list gives: the highest level among its Exhaustion entries, 0 when there is none. */
export function exhaustionLevel(conditions: readonly string[]): number {
  let level = 0;
  for (const name of conditions) {
    const found = exhaustionLevelOf(name);
    if (found !== null && found > level) level = found;
  }
  return level;
}

/**
 * The list with its Exhaustion entry set to "Exhaustion N" (capped at 6), kept where the first entry stood or
 * appended. Level 0 or below removes every Exhaustion entry.
 */
export function setExhaustionLevel(conditions: readonly string[], level: number): string[] {
  const target = Math.min(MAX_EXHAUSTION, Math.floor(level));
  const replaceAt = conditions.findIndex(name => exhaustionLevelOf(name) !== null);
  const isOther = (name: string) => exhaustionLevelOf(name) === null;
  if (!(target >= 1)) return conditions.filter(isOther);
  if (replaceAt < 0) return [...conditions, `${EXHAUSTION} ${target}`];
  return [
    ...conditions.slice(0, replaceAt).filter(isOther),
    `${EXHAUSTION} ${target}`,
    ...conditions.slice(replaceAt + 1).filter(isOther),
  ];
}

/**
 * The patch that sets a Character's Exhaustion Level. Every Exhaustion write goes through it. `maximumOf` is the one
 * hit point maximum (`maxHp`, or the Evaluated Character's), read with the new conditions: when current HP is above
 * it, the patch sets current HP to it. Temp HP and a level that falls leave current HP alone.
 */
export function exhaustionPatch(
  character: Character,
  level: number,
  maximumOf: (character: Character) => number
): Partial<Character> {
  const conditions = setExhaustionLevel(character.conditions ?? [], level);
  const current = character.currentHp ?? maximumOf(character);
  const maximum = maximumOf({ ...character, conditions });
  if (current > maximum) return { conditions, currentHp: maximum };
  return { conditions };
}

/** The first name in `candidates` the list holds, matched case-insensitively and returned as written in `candidates`. */
function firstOf(conditions: readonly string[], candidates: readonly string[]): string | null {
  for (const name of conditions) {
    const match = candidates.find(candidate => candidate.toLowerCase() === name.toLowerCase());
    if (match) return match;
  }
  return null;
}

/** The causes a rule list gives: each rule's condition once, in table order, Exhaustion at its own level. */
function causesOf(conditions: readonly string[], rules: Rule[]): string[] {
  const level = exhaustionLevel(conditions);
  const causes: string[] = [];
  for (const rule of rules) {
    if (rule.condition === EXHAUSTION) {
      if (level >= (rule.from ?? 1)) causes.push(`${EXHAUSTION} ${level}`);
    } else if (firstOf(conditions, [rule.condition])) {
      causes.push(rule.condition);
    }
  }
  return causes;
}

/**
 * The Condition Mode for one roll. Advantage and disadvantage from different conditions cancel to a plain
 * Roll with no causes. Causes are listed in the table's order.
 */
export function conditionMode(conditions: readonly string[], roll: RollKind): ConditionMode {
  const cls = rollClass(roll);
  const disadvantage = causesOf(conditions, DISADVANTAGE[cls]);
  const advantage = causesOf(conditions, ADVANTAGE[cls]);
  if (disadvantage.length && advantage.length) return { mode: "none", causes: [] };
  if (disadvantage.length) return { mode: "disadvantage", causes: disadvantage };
  if (advantage.length) return { mode: "advantage", causes: advantage };
  return { mode: "none", causes: [] };
}

/** The condition that makes a save of this ability fail without a Roll, or null. Only Strength and Dexterity saves can. */
export function automaticFailure(conditions: readonly string[], ability: AbilityKey): string | null {
  if (ability !== "str" && ability !== "dex") return null;
  return firstOf(conditions, AUTOMATIC_FAILURE_CONDITIONS);
}

export function isIncapacitatingCondition(name: string): boolean {
  return firstOf([name], INCAPACITATING_CONDITIONS) !== null;
}

/** The first incapacitating condition in the list, named as the rules name it, or null. */
export function incapacitatingCondition(conditions: readonly string[]): string | null {
  return firstOf(conditions, INCAPACITATING_CONDITIONS);
}

export type MovementMode = "walk" | "swim" | "climb" | "fly";
export type SpeedRecord = Partial<Record<MovementMode, number>>;

/**
 * What a condition does to a movement speed: multiply by `factor` (0 stops it, 0.5 halves it, rounded down), and
 * `cause` names the condition as the list shows it, or null when nothing applies. Grappled and Restrained come first,
 * then Exhaustion from level 5 (stop) or level 2 to 4 (half).
 */
export function speedEffect(conditions: readonly string[]): { factor: 0 | 0.5 | 1; cause: string | null } {
  const stopped = firstOf(conditions, ["Grappled", "Restrained"]);
  if (stopped) return { factor: 0, cause: stopped };
  const level = exhaustionLevel(conditions);
  if (level >= 5) return { factor: 0, cause: `${EXHAUSTION} ${level}` };
  if (level >= 2) return { factor: 0.5, cause: `${EXHAUSTION} ${level}` };
  return { factor: 1, cause: null };
}

/**
 * The speed each mode reads under the conditions, with its cause, for every mode the record gives. Walk is always
 * present (a missing walk speed reads 0); swim, climb and fly count only when above 0. Modes the conditions leave
 * alone are absent from the result.
 */
export function speedCauses(
  record: SpeedRecord,
  conditions: readonly string[]
): Partial<Record<MovementMode, { speed: number; cause: string }>> {
  const { factor, cause } = speedEffect(conditions);
  if (cause === null || factor === 1) return {};
  const result: Partial<Record<MovementMode, { speed: number; cause: string }>> = {};
  const modes: MovementMode[] = ["walk", "swim", "climb", "fly"];
  for (const mode of modes) {
    const base = record[mode];
    if (mode !== "walk" && !(base != null && base > 0)) continue;
    result[mode] = { speed: Math.floor((base ?? 0) * factor), cause };
  }
  return result;
}
