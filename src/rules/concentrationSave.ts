// The Concentration Save an HP action asks for, and how its roll resolves. Pure: the roll goes through the
// roll seam the caller passes in, and nothing here touches storage.

import type { Character } from "../types/character.ts";
import type { RollAndPublish } from "./actionRolls.ts";
import { endConcentration, startConcentration, type ConcentrationRecord } from "./concentration.ts";
import { rollD20, type D20Mode, type RandomSource, type Roll } from "./dice.ts";
import type { HitPointAction, HitPointPoolPatch } from "./hitPointPool.ts";
import type { RollLogEntryInput } from "./rollLog.ts";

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

/**
 * The outcome of a save: a total at or above the DC keeps concentration (no patch); a lower one ends it.
 * The caller keeps the held spell and restores it with `keepConcentrationPatch` if the player asks.
 */
export function resolveConcentrationSave(roll: Pick<Roll, "total">, dc: number): { kept: boolean; patch: Partial<Character> } {
  if (roll.total >= dc) return { kept: true, patch: {} };
  return { kept: false, patch: { concentration: endConcentration() } };
}

/** The patch that restores a concentration a failed save ended. */
export function keepConcentrationPatch(held: ConcentrationRecord): Partial<Character> {
  return { concentration: startConcentration(held) };
}

/** What one save's result card needs: the completed Roll, its DC and mode, and the spell it would keep. */
export interface ConcentrationSaveRollInput {
  roll: Roll;
  dc: number;
  mode: D20Mode;
  held: ConcentrationRecord;
  characterName?: string;
  /** Called with the patch that restores the held spell when the player presses Keep on a failed save. */
  onKeep: (patch: Partial<Character>) => void;
}

/**
 * The roll log entry for a finished save. A failed save says concentration ends and offers Keep on the
 * card; a passed one carries no follow-up.
 */
export function concentrationSaveRollEntry(input: ConcentrationSaveRollInput): RollLogEntryInput {
  const { kept } = resolveConcentrationSave(input.roll, input.dc);
  const source = kept ? `Concentration Save · DC ${input.dc}` : `Concentration Save · DC ${input.dc} · Concentration ends`;
  return {
    roll: input.roll,
    source,
    characterName: input.characterName,
    d20Mode: input.mode,
    followUp: kept
      ? undefined
      : { label: "Keep concentration", rolls: false, onPress: () => input.onKeep(keepConcentrationPatch(input.held)) },
  };
}

export interface ConcentrationSaveOptions {
  constitutionBonus: number;
  mode: D20Mode;
  dc: number;
  held: ConcentrationRecord;
  characterName?: string;
  onKeep: (patch: Partial<Character>) => void;
}

/** The Constitution save roll, published through the roll seam with the chosen mode. */
export function rollConcentrationSave(options: ConcentrationSaveOptions, rollAndPublish: RollAndPublish, random?: RandomSource): Roll {
  let made: Roll | null = null;
  rollAndPublish((seamRandom) => {
    const roll = rollD20(options.constitutionBonus, options.mode, random ?? seamRandom);
    made = roll;
    return concentrationSaveRollEntry({
      roll,
      dc: options.dc,
      mode: options.mode,
      held: options.held,
      characterName: options.characterName,
      onKeep: options.onKeep,
    });
  });
  if (made === null) throw new Error("The roll seam did not make the Roll");
  return made;
}
