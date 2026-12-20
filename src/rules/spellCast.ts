import type { Character } from "../types/character.ts";
import {
  getSpellSlotLedger,
  togglePactSlot,
  toggleSpellSlot,
  type SpellbookLedger,
} from "./characterSpells.ts";

/** One slot a spell can spend: a standard spell slot or a pact slot, at the level it is spent at. */
export interface CastSlot {
  kind: "slot" | "pact";
  level: number;
}

/** The save a spell calls for, with the owner's DC. `ability` is the three-letter form, such as "DEX". */
export interface CastSave {
  ability: string;
  dc: number;
}

/**
 * What a cast of one spell can do: free (a cantrip), a choice among the slots it can spend, or blocked with
 * the reason. A spell that calls for a save carries the DC and ability whatever the state.
 */
export type CastOffer =
  | { state: "free"; save: CastSave | null }
  | { state: "spend"; options: CastSlot[]; save: CastSave | null }
  | { state: "blocked"; reason: string; save: CastSave | null };

export const WILD_SHAPE_CAST_REASON = "Can't cast in Wild Shape";

/** The Druid level from which Beast Spells lets a Druid cast druid spells while in Wild Shape (SRD). */
export const BEAST_SPELLS_DRUID_LEVEL = 18;

/**
 * The reason a cast is blocked by Wild Shape, or null when it is not. While a Wild Shape is active every cast is
 * blocked, except a druid spell of a Druid at Beast Spells level. `druidLevel` is the Druid class level, not the
 * character's total level. Any cast offer, including the ones for dice, Mystic Arcanum and at-will costs, passes
 * this reason to `castOffer`.
 */
export function wildShapeCastBlock(
  character: { activeWildShape?: unknown },
  cast: { druidSpell: boolean; druidLevel: number },
): string | null {
  if (!character.activeWildShape) return null;
  if (cast.druidSpell && cast.druidLevel >= BEAST_SPELLS_DRUID_LEVEL) return null;
  return WILD_SHAPE_CAST_REASON;
}

/**
 * The slots a spell of this level may spend from the ledger: every free standard slot and the free pact slot
 * at or above its level, lowest first, with the pact slot before a standard slot of the same level. A non-null
 * `blocked` reason, such as `wildShapeCastBlock`'s, blocks the cast whatever the slots.
 */
export function castOffer(
  ledger: SpellbookLedger,
  spell: { level: number; savingThrows?: readonly string[] },
  owner: { spellSaveDc: number },
  blocked: string | null = null,
): CastOffer {
  const save = spell.savingThrows && spell.savingThrows.length > 0
    ? { ability: spell.savingThrows[0].slice(0, 3).toUpperCase(), dc: owner.spellSaveDc }
    : null;
  if (blocked !== null) return { state: "blocked", reason: blocked, save };
  if (spell.level === 0) return { state: "free", save };

  const options: CastSlot[] = [];
  for (const slot of ledger.standardSlots) {
    if (slot.level >= spell.level && slot.remaining > 0) options.push({ kind: "slot", level: slot.level });
  }
  if (ledger.pactSlots && ledger.pactSlots.level >= spell.level && ledger.pactSlots.remaining > 0) {
    options.push({ kind: "pact", level: ledger.pactSlots.level });
  }
  options.sort((a, b) => a.level - b.level || (a.kind === b.kind ? 0 : a.kind === "pact" ? -1 : 1));

  if (options.length === 0) {
    return { state: "blocked", reason: `No ${ordinal(spell.level)}-level or higher slots`, save };
  }
  return { state: "spend", options, save };
}

/** Spends one slot of the chosen option. Exactly one slot of that kind and level is used. */
export function applyCast(character: Character, option: CastSlot): Character {
  const ledger = getSpellSlotLedger(character);
  if (option.kind === "pact") {
    return togglePactSlot(character, ledger.pactSlots?.used ?? 0);
  }
  const used = ledger.standardSlots.find((slot) => slot.level === option.level)?.used ?? 0;
  return toggleSpellSlot(character, option.level, used);
}

function ordinal(level: number): string {
  if (level === 1) return "1st";
  if (level === 2) return "2nd";
  if (level === 3) return "3rd";
  return `${level}th`;
}
