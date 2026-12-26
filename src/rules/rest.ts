import type { Character, ResourceCounter } from "../types/character.ts";
import { maxHp } from "./hp.ts";
import { exhaustionLevel, setExhaustionLevel } from "./conditionEffects.ts";
import { clearChangeableChoices } from "./ruleChoices.ts";
import { endConcentration } from "./concentration.ts";
import { isValidHitDie, recoverHitDiceLongRest } from "./hitDice.ts";

export interface ShortRestOptions {
  healedHp?: number;
  spentDice?: Record<string, number>;
}

/**
 * Applies the benefits of a Short Rest (1 hour in 5e rules):
 * - Resets warlock pact slots (`pactSlotsUsed = 0` and legacy `usedPactSlots = 0`).
 * - Resets resource counters with `resetOn === "short"`.
 * - Preserves resource counters with `resetOn === "long"`.
 * - Applies `healedHp` to `currentHp`, capped at `maxHp(character)`.
 * - Records spent dice into `usedHitDice`.
 */
export function applyShortRest(
  character: Character,
  options?: ShortRestOptions
): Character;
export function applyShortRest(
  character: Character,
  healedHp?: number,
  spentDice?: Record<string, number>
): Character;
export function applyShortRest(
  character: Character,
  optionsOrHealedHp?: ShortRestOptions | number,
  spentDiceArg?: Record<string, number>
): Character {
  let healedHp = 0;
  let spentDice: Record<string, number> | undefined;

  if (typeof optionsOrHealedHp === "number") {
    healedHp = optionsOrHealedHp;
    spentDice = spentDiceArg;
  } else if (optionsOrHealedHp && typeof optionsOrHealedHp === "object") {
    healedHp = optionsOrHealedHp.healedHp ?? 0;
    spentDice = optionsOrHealedHp.spentDice;
  }

  // Reset resource counters with resetOn === "short"
  const nextResourceCounters: Record<string, ResourceCounter> = {};
  for (const [key, counter] of Object.entries(character.resourceCounters ?? {})) {
    if (counter.resetOn === "short") {
      nextResourceCounters[key] = { ...counter, current: counter.max };
    } else {
      nextResourceCounters[key] = { ...counter };
    }
  }

  // Heal HP capped at maxHp
  const max = maxHp(character);
  const current = character.currentHp ?? 0;
  const nextHp = healedHp > 0 ? Math.min(max, current + healedHp) : current;

  // Record spent dice into usedHitDice
  const nextUsedHitDice: Record<string, number> = { ...(character.usedHitDice ?? {}) };
  if (spentDice) {
    for (const [die, count] of Object.entries(spentDice)) {
      if (typeof count === "number" && count > 0 && isValidHitDie(die)) {
        nextUsedHitDice[die] = (nextUsedHitDice[die] ?? 0) + count;
      }
    }
  }

  const nextDeathSaves =
    character.currentHp === 0 && nextHp > 0
      ? { successes: 0, failures: 0 }
      : character.deathSaves
        ? { ...character.deathSaves }
        : { successes: 0, failures: 0 };

  return {
    ...character,
    currentHp: nextHp,
    deathSaves: nextDeathSaves,
    pactSlotsUsed: 0,
    usedPactSlots: 0,
    usedHitDice: nextUsedHitDice,
    resourceCounters: nextResourceCounters,
  };
}

/** The conditions a Long Rest leaves: the Exhaustion Level lowered by one, the other conditions kept in order. */
export function conditionsAfterLongRest(conditions: readonly string[]): string[] {
  return setExhaustionLevel(conditions, exhaustionLevel(conditions) - 1);
}

/**
 * Applies the benefits of a Long Rest (8 hours in 5e rules):
 * - Heals `currentHp` to full `maxHp(character)`.
 * - Resets `tempHp` to 0.
 * - Recovers at most `Math.max(1, Math.floor(totalLevel(character) / 2))` hit dice across used hit dice.
 * - Resets all resource counters (`resetOn === "short"` and `resetOn === "long"`).
 * - Resets `pactSlotsUsed`, legacy `usedPactSlots`, and `usedSpellSlots`.
 * - Decrements Exhaustion condition: e.g. "Exhaustion 2" -> "Exhaustion 1", "Exhaustion 1" -> removed, "Exhaustion" -> removed.
 *   Unrelated conditions like "Poisoned", "Blinded" are preserved.
 * - Ends concentration.
 */
export function applyLongRest(
  character: Character,
  diceToRecover?: Record<string, number>
): Character {
  const nextConditions = conditionsAfterLongRest(character.conditions ?? []);
  // The maximum is read after the level falls, so Exhaustion 4 heals to the full maximum.
  const max = maxHp({ ...character, conditions: nextConditions });
  const nextUsedHitDice = recoverHitDiceLongRest(character, diceToRecover).usedHitDice;

  // Reset resource counters (both short and long)
  const nextResourceCounters: Record<string, ResourceCounter> = {};
  for (const [key, counter] of Object.entries(character.resourceCounters ?? {})) {
    if (counter.resetOn === "short" || counter.resetOn === "long") {
      nextResourceCounters[key] = { ...counter, current: counter.max };
    } else {
      nextResourceCounters[key] = { ...counter };
    }
  }

  return {
    ...clearChangeableChoices(character),
    currentHp: max,
    tempHp: 0,
    deathSaves: { successes: 0, failures: 0 },
    usedHitDice: nextUsedHitDice,
    usedSpellSlots: {},
    pactSlotsUsed: 0,
    usedPactSlots: 0,
    sorceryPointsUsed: 0,
    resourceCounters: nextResourceCounters,
    conditions: nextConditions,
    activeWildShape: null,
    mysticArcanumSpent: {},
    concentration: endConcentration(),
  };
}
