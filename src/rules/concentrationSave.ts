// The Concentration Save an HP action asks for, and how its roll resolves. Pure: the roll goes through the
// roll seam the caller passes in, and nothing here touches storage.

import type { Character } from "../types/character.ts";
import type { RollAndPublish } from "./actionRolls.ts";
import { endConcentration, startConcentration } from "./concentration.ts";
import { rollD20, type D20Mode, type RandomSource, type Roll } from "./dice.ts";
import type { HitPointAction, HitPointPoolPatch } from "./hitPointPool.ts";

/** The DC for damage of the given size: half of it, never below 10. */
export function concentrationSaveDc(damage: number): number {
  return Math.max(10, Math.floor(damage / 2));
}

/**
 * The save an HP action asks for, or null. It takes the whole hit (temp HP included, and a Wild Shape's
 * leftover already in the patch). It needs damage of 2 or more to a concentrating character who is still
 * above 0 HP afterwards. A patch with no change (a Wild Shape target with no form) asks nothing.
 */
export function concentrationSaveRequest(
  character: Pick<Character, "concentration" | "currentHp">,
  action: HitPointAction,
  patch: HitPointPoolPatch,
): { dc: number } | null {
  if (!character.concentration) return null;
  if (action.kind !== "damage" || action.amount < 2) return null;
  if (Object.keys(patch).length === 0) return null;
  const hpAfter = patch.currentHp ?? character.currentHp;
  if (hpAfter <= 0) return null;
  return { dc: concentrationSaveDc(action.amount) };
}

/** The Constitution save roll, published through the roll seam with the chosen mode. */
export function rollConcentrationSave(
  constitutionBonus: number,
  mode: D20Mode,
  rollAndPublish: RollAndPublish,
  characterName?: string,
  random?: RandomSource,
): Roll {
  let made: Roll | null = null;
  rollAndPublish((seamRandom) => {
    const roll = rollD20(constitutionBonus, mode, random ?? seamRandom);
    made = roll;
    return { roll, source: "Concentration Save", characterName, d20Mode: mode };
  });
  if (made === null) throw new Error("The roll seam did not make the Roll");
  return made;
}

/**
 * The outcome of a save: a total at or above the DC keeps concentration (no patch); a lower one ends it.
 * The caller keeps the held spell and restores it with `keepConcentrationPatch` if the player asks.
 */
export function resolveConcentrationSave(roll: Pick<Roll, "total">, dc: number): { kept: boolean; patch: Partial<Character> } {
  if (roll.total >= dc) return { kept: true, patch: {} };
  return { kept: false, patch: { concentration: endConcentration() } };
}

/** The patch that restores a concentration a failed save ended. */
export function keepConcentrationPatch(held: NonNullable<Character["concentration"]>): Partial<Character> {
  return { concentration: startConcentration(held) };
}
