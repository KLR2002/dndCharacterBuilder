import type { SpellRoll } from "../types/models.ts";

/**
 * Reviewed spell Rolls for spells whose tagged text the extractor reads wrongly (ADR 0028).
 *
 * Names only: each entry says which spell (name and source) rolls which dice, with its reason. An entry replaces the
 * rolls the extractor reads for that spell, and `rolls: []` gives the spell no rolls. The scraper applies an entry
 * only to the spell it names in that source.
 *
 * A TypeScript module rather than a JSON file, because the in-app scraper bundles these modules and cannot read
 * files at runtime.
 */
export interface SpellRollOverride {
  name: string;
  source: string;
  reason: string;
  rolls: SpellRoll[];
}

export const SPELL_ROLL_OVERRIDES: SpellRollOverride[] = [
  {
    name: "Elemental Weapon",
    source: "PHB",
    reason: "its upcast tags give the total damage at each level, not an increase per slot level",
    rolls: [{ kind: "damage", dice: "1d4" }],
  },
  {
    name: "Wall of Thorns",
    source: "PHB",
    reason: "the upcast grows both damage rolls, and the extractor grows only the first",
    rolls: [
      { kind: "damage", dice: "7d8", type: "piercing", perSlot: { dice: "1d8", every: 1 } },
      { kind: "damage", dice: "7d8", type: "slashing", perSlot: { dice: "1d8", every: 1 } },
    ],
  },
  {
    name: "Wall of Thorns",
    source: "XPHB",
    reason: "the upcast grows both damage rolls, and the extractor grows only the first",
    rolls: [
      { kind: "damage", dice: "7d8", type: "piercing", perSlot: { dice: "1d8", every: 1 } },
      { kind: "damage", dice: "7d8", type: "slashing", perSlot: { dice: "1d8", every: 1 } },
    ],
  },
  {
    name: "Animate Objects",
    source: "PHB",
    reason: "its dice are the attacks of the animated objects, in a table, not a roll made when casting",
    rolls: [],
  },
];
