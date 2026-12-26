import type { Character } from "../types/character.ts";
import type { ResolvedAncestry } from "./types.ts";
import type { ClassData } from "../types/dnd5e.ts";
import { hitDieOf } from "./classData.ts";
import { allCatalogClasses } from "./catalogs.ts";
import { effectiveScores, hasFeat } from "./abilities.ts";
import { totalLevel } from "./proficiencies.ts";
import { exhaustionLevel } from "./conditionEffects.ts";

/** The Exhaustion Level from which the hit point maximum is halved (SRD). */
const EXHAUSTION_HALVES_MAX_HP = 4;

/** The key a class level's rolled die face is recorded under on the Character. */
export function rolledHitPointsKey(className: string, level: number): string {
  return `${className}__${level}`;
}

/** Records the die face a rolled class level rolled. The record stays until the level is removed. */
export function recordRolledHitPoints(
  character: Character,
  className: string,
  level: number,
  amount: number
): Character {
  return {
    ...character,
    rolledHitPoints: { ...character.rolledHitPoints, [rolledHitPointsKey(className, level)]: amount },
  };
}

/** Drops one class level's rolled Hit Points record, when that level is removed. */
export function dropRolledHitPoints(character: Character, className: string, level: number): Character {
  const key = rolledHitPointsKey(className, level);
  if (!character.rolledHitPoints || !(key in character.rolledHitPoints)) return character;
  const rolledHitPoints = { ...character.rolledHitPoints };
  delete rolledHitPoints[key];
  return {
    ...character,
    rolledHitPoints: Object.keys(rolledHitPoints).length > 0 ? rolledHitPoints : undefined,
  };
}

/** The hit point maximum the Character has: its override or its class levels, halved at Exhaustion 4 and above. */
export function maxHp(character: Character, opts: ResolvedAncestry = {}, classes: readonly ClassData[] = allCatalogClasses()): number {
  const full = unhalvedMaxHp(character, opts, classes);
  return exhaustionLevel(character.conditions ?? []) >= EXHAUSTION_HALVES_MAX_HP ? Math.max(1, Math.floor(full / 2)) : full;
}

function unhalvedMaxHp(character: Character, opts: ResolvedAncestry, classes: readonly ClassData[]): number {
  if (character.maxHpOverride != null && character.maxHpOverride > 0) return character.maxHpOverride;
  const con = effectiveScores(character, opts).modifiers.con;
  const isHillDwarf =
    character.race?.name === "Dwarf" &&
    (character.race.subraceName === "Hill" || character.race.subraceName === "Hill Dwarf");
  const dwarvenToughness = isHillDwarf ? totalLevel(character) : 0;
  if (!character.classes.length) return Math.max(1, 10 + con + (isHillDwarf ? 1 : 0));
  let hp = 0, first = true;
  for (const c of character.classes) {
    const die = hitDieOf(c, classes);
    for (let level = 1; level <= c.level; level++) {
      const rolled = character.rolledHitPoints?.[rolledHitPointsKey(c.className, level)];
      // A rolled level stores its die face; the current Constitution modifier is added on every read.
      hp += Math.max(1, (rolled ?? (first ? die : Math.floor(die / 2) + 1)) + con);
      first = false;
    }
  }
  return Math.max(1, hp + (hasFeat(character, "Tough") ? 2 * totalLevel(character) : 0) + dwarvenToughness);
}
export function hitDiceByType(character: Character, classes: readonly ClassData[] = allCatalogClasses()) {
  const pools: Record<string, { total: number; used: number; remaining: number }> = {};
  for (const c of character.classes) {
    const key = `d${hitDieOf(c, classes)}`;
    pools[key] ??= { total: 0, used: 0, remaining: 0 };
    pools[key].total += c.level;
  }
  const usedMap = character.usedHitDice ?? {};
  for (const [key, pool] of Object.entries(pools)) {
    pool.used = Math.min(pool.total, Math.max(0, usedMap[key] || 0));
    pool.remaining = pool.total - pool.used;
  }
  return pools;
}
