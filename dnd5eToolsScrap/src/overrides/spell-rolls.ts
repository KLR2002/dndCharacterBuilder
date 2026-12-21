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

/** Toll the Dead's dice depend on the target's hit points: the cast rolls one set, chosen when it is cast. */
const TOLL_THE_DEAD_ROLLS: SpellRoll[] = [
  {
    kind: "damage",
    dice: "1d8",
    type: "necrotic",
    cantrip: { 1: "1d8", 5: "2d8", 11: "3d8", 17: "4d8" },
    choice: "Target at full HP",
  },
  {
    kind: "damage",
    dice: "1d12",
    type: "necrotic",
    cantrip: { 1: "1d12", 5: "2d12", 11: "3d12", 17: "4d12" },
    choice: "Target missing HP",
  },
];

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
  {
    name: "Reincarnate",
    source: "PHB",
    reason: "its d100 is the DM's race table, not a healing roll",
    rolls: [],
  },
  {
    name: "Call Lightning",
    source: "PHB",
    reason: "its extra 1d10 is the stormy-weather bonus, not a second roll; the upcast grows the one bolt",
    rolls: [{ kind: "damage", dice: "3d10", type: "lightning", perSlot: { dice: "1d10", every: 1 } }],
  },
  {
    name: "Delayed Blast Fireball",
    source: "PHB",
    reason: "its second 1d6 is the growth while the bead has not detonated; the base damage is one fire roll",
    rolls: [{ kind: "damage", dice: "12d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }],
  },
  {
    name: "Spirit Guardians",
    source: "PHB",
    reason: "the caster picks radiant or necrotic damage, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Fire Shield",
    source: "PHB",
    reason: "the caster picks a warm or a chill shield, and its damage is rolled when a creature hits",
    rolls: [],
  },
  {
    name: "Prismatic Spray",
    source: "PHB",
    reason: "a d8 picks one ray, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Prismatic Wall",
    source: "PHB",
    reason: "its layers are passed through or destroyed, not rolled when cast",
    rolls: [],
  },
  {
    name: "Storm of Vengeance",
    source: "PHB",
    reason: "the cloud's 2d6 thunder is rolled when it appears; its later turns' damage is rolled on those turns, not when cast",
    rolls: [{ kind: "damage", dice: "2d6", type: "thunder" }],
  },
  {
    name: "Forbiddance",
    source: "PHB",
    reason: "its damage is rolled when a chosen creature enters, and the caster picks radiant or necrotic",
    rolls: [],
  },
  {
    name: "Glyph of Warding",
    source: "PHB",
    reason: "its damage is rolled when the glyph triggers, and the caster picks the damage type",
    rolls: [],
  },
  {
    name: "Alter Self",
    source: "PHB",
    reason: "the caster picks one option, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Dimension Door",
    source: "PHB",
    reason: "its damage is rolled only when the destination is occupied",
    rolls: [],
  },
  {
    name: "Meld into Stone",
    source: "PHB",
    reason: "its damage is rolled only when the stone expels the caster",
    rolls: [],
  },
  {
    name: "Teleport",
    source: "PHB",
    reason: "its damage is rolled only on a mishap, from the DM's table",
    rolls: [],
  },
  {
    name: "Contact Other Plane",
    source: "PHB",
    reason: "its damage falls on the caster after a failed save, not on a target",
    rolls: [],
  },
  {
    name: "Mordenkainen's Faithful Hound",
    source: "PHB",
    reason: "its bite is rolled at the start of each of the caster's turns",
    rolls: [],
  },
  {
    name: "Wish",
    source: "PHB",
    reason: "its dice are rolled on the DM's ruling of an unusual wish, not when cast",
    rolls: [],
  },
  {
    name: "Geas",
    source: "PHB",
    reason: "its damage is rolled when the charmed creature disobeys",
    rolls: [],
  },
  {
    name: "Toll the Dead",
    source: "XGE",
    reason: "the d12 is the wounded-target alternative to the d8, so the cast rolls one of the two",
    rolls: TOLL_THE_DEAD_ROLLS,
  },
  {
    name: "Toll the Dead",
    source: "XPHB",
    reason: "the d12 is the wounded-target alternative to the d8, so the cast rolls one of the two",
    rolls: TOLL_THE_DEAD_ROLLS,
  },
  {
    name: "Call Lightning",
    source: "XPHB",
    reason: "its extra 1d10 is the stormy-weather bonus, not a second roll; the upcast grows the one bolt",
    rolls: [{ kind: "damage", dice: "3d10", type: "lightning", perSlot: { dice: "1d10", every: 1 } }],
  },
  {
    name: "Delayed Blast Fireball",
    source: "XPHB",
    reason: "its second 1d6 is the growth while the bead has not detonated; the base damage is one fire roll",
    rolls: [{ kind: "damage", dice: "12d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }],
  },
  {
    name: "Storm of Vengeance",
    source: "XPHB",
    reason: "the cloud's 2d6 thunder is rolled when it appears; its later turns' damage is rolled on those turns, not when cast",
    rolls: [{ kind: "damage", dice: "2d6", type: "thunder" }],
  },
  {
    name: "Spirit Guardians",
    source: "XPHB",
    reason: "the caster picks radiant or necrotic damage, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Fire Shield",
    source: "XPHB",
    reason: "the caster picks a warm or a chill shield, and its damage is rolled when a creature hits",
    rolls: [],
  },
  {
    name: "Prismatic Spray",
    source: "XPHB",
    reason: "a d8 picks one ray, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Prismatic Wall",
    source: "XPHB",
    reason: "its layers are passed through or destroyed, not rolled when cast",
    rolls: [],
  },
  {
    name: "Forbiddance",
    source: "XPHB",
    reason: "its damage is rolled when a chosen creature enters, and the caster picks radiant or necrotic",
    rolls: [],
  },
  {
    name: "Glyph of Warding",
    source: "XPHB",
    reason: "its damage is rolled when the glyph triggers, and the caster picks the damage type",
    rolls: [],
  },
  {
    name: "Alter Self",
    source: "XPHB",
    reason: "the caster picks one option, so no one set of dice is rolled",
    rolls: [],
  },
  {
    name: "Dimension Door",
    source: "XPHB",
    reason: "its damage is rolled only when the destination is occupied",
    rolls: [],
  },
  {
    name: "Meld into Stone",
    source: "XPHB",
    reason: "its damage is rolled only when the stone expels the caster",
    rolls: [],
  },
  {
    name: "Teleport",
    source: "XPHB",
    reason: "its damage is rolled only on a mishap, from the DM's table",
    rolls: [],
  },
  {
    name: "Contact Other Plane",
    source: "XPHB",
    reason: "its damage falls on the caster after a failed save, not on a target",
    rolls: [],
  },
  {
    name: "Mordenkainen's Faithful Hound",
    source: "XPHB",
    reason: "its bite is rolled at the start of each of the caster's turns",
    rolls: [],
  },
  {
    name: "Wish",
    source: "XPHB",
    reason: "its 1d10 per spell level is taken when the caster casts a later spell, not when Wish is cast",
    rolls: [],
  },
  {
    name: "Geas",
    source: "XPHB",
    reason: "its damage is rolled when the charmed creature disobeys",
    rolls: [],
  },
];
