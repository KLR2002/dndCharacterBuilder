import test from "node:test";
import assert from "node:assert/strict";
import { scrapeSpells, spellRollsOf } from "../src/scrapers/spells.ts";
import type { ToolsClient } from "../src/types/models.ts";

// Every name and sentence in this file is invented. The tags follow the 5e.tools shape: {@damage} and {@dice} in `entries`,
// {@scaledamage} and {@scaledice} in `entriesHigherLevel`, `scalingLevelDice` for cantrips, and the HL and THP miscTags.

const higher = (text: string) => [{ type: "entries", name: "At Higher Levels", entries: [text] }];

test("a damage tag gives a damage roll, and the damage type word after it names the type", () => {
  const rolls = spellRollsOf({ name: "Sample Blast", source: "AAA", entries: ["The target takes {@damage 3d6} thunder damage."] });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "3d6", type: "thunder" }]);
});

test("a damage tag whose type the text does not name gives a roll with no type", () => {
  const rolls = spellRollsOf({
    name: "Sample Choice",
    source: "AAA",
    entries: ["Pick a kind of energy. The target takes {@damage 3d8} damage of the kind you picked."],
  });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "3d8" }]);
});

test("a dice tag in a healing spell gives a healing roll, and the modifier after it sets addModifier", () => {
  const rolls = spellRollsOf({
    name: "Sample Mend",
    source: "AAA",
    miscTags: ["HL"],
    entries: ["The creature regains {@dice 1d8} + your spellcasting ability modifier hit points."],
  });
  assert.deepStrictEqual(rolls, [{ kind: "healing", dice: "1d8", addModifier: true }]);
});

test("a dice tag in a healing spell is healing only when its sentence restores hit points", () => {
  assert.equal(
    spellRollsOf({ name: "Sample Servant", source: "AAA", miscTags: ["HL"], entries: ["The servant serves you for {@dice 2d4} days."] }),
    undefined,
  );
  assert.equal(
    spellRollsOf({ name: "Sample Table", source: "AAA", miscTags: ["HL"], entries: ["The DM rolls a {@dice d100} and consults the table below."] }),
    undefined,
  );
  assert.equal(
    spellRollsOf({
      name: "Sample Shrine",
      source: "AAA",
      miscTags: ["HL"],
      entries: ["Each creature must roll a {@dice d4} and subtract the number rolled from its attack roll."],
    }),
    undefined,
  );
});

test("a healing dice tag whose sentence says regains, restores or gains hit points is healing", () => {
  assert.deepStrictEqual(
    spellRollsOf({
      name: "Sample Touch",
      source: "AAA",
      miscTags: ["HL"],
      entries: ["A creature you touch regains {@dice 2d8} {@variantrule Hit Points|XPHB} at once."],
    }),
    [{ kind: "healing", dice: "2d8" }],
  );
  assert.deepStrictEqual(
    spellRollsOf({ name: "Sample Restoring", source: "AAA", miscTags: ["HL"], entries: ["Each ally in the area restores {@dice 3d6} hit points."] }),
    [{ kind: "healing", dice: "3d6" }],
  );
  assert.deepStrictEqual(
    spellRollsOf({
      name: "Sample Feast",
      source: "AAA",
      miscTags: ["HL"],
      entries: ["Its hit point maximum also increases by {@dice 2d10}, and it gains the same number of hit points."],
    }),
    [{ kind: "healing", dice: "2d10" }],
  );
});

test("a reviewed override with no rolls gives its spell none, and one with rolls replaces the extracted rolls", () => {
  const scaled = {
    name: "Sample Ward Rise",
    source: "AAA",
    entries: ["The target takes {@damage 1d4} fire damage."],
    entriesHigherLevel: higher("The damage increases by {@scaledamage 1d4|3-9|2d4} for each slot level above 4th."),
  };
  assert.equal(spellRollsOf({ name: "Sample Object", source: "AAA", entries: ["It strikes for {@damage 1d6} bludgeoning damage."] }, [
    { name: "Sample Object", source: "AAA", reason: "its dice are attacks, not a roll made when casting", rolls: [] },
  ]), undefined);
  assert.deepStrictEqual(
    spellRollsOf(scaled, [
      { name: "Sample Ward Rise", source: "BBB", reason: "names another source", rolls: [] },
      { name: "Sample Ward Rise", source: "AAA", reason: "the upcast tag gives totals, not increments", rolls: [{ kind: "damage", dice: "1d4", type: "fire" }] },
    ]),
    [{ kind: "damage", dice: "1d4", type: "fire" }],
  );
});

test("a dice tag in a temporary hit point spell gives a temp HP roll", () => {
  const rolls = spellRollsOf({
    name: "Sample Ward Up",
    source: "AAA",
    miscTags: ["THP"],
    entries: ["The creature gains {@dice 1d4} temporary hit points."],
  });
  assert.deepStrictEqual(rolls, [{ kind: "tempHp", dice: "1d4" }]);
});

test("a dice tag in a spell that is neither healing nor temporary HP is not a roll", () => {
  const rolls = spellRollsOf({
    name: "Sample Slumber",
    source: "AAA",
    entries: ["Roll {@dice 5d8}; the total is how many creatures this spell can affect."],
  });
  assert.equal(rolls, undefined);
});

test("a damage tag in a healing spell is still damage", () => {
  const rolls = spellRollsOf({
    name: "Sample Burst Mend",
    source: "AAA",
    miscTags: ["HL"],
    entries: ["The target takes {@damage 2d6} fire damage, and the caster regains {@dice 1d4} hit points."],
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "2d6", type: "fire" },
    { kind: "healing", dice: "1d4" },
  ]);
});

test("a spell with no damage, healing or temporary HP dice carries no rolls", () => {
  assert.equal(spellRollsOf({ name: "Sample Glow", source: "AAA", entries: ["A light shines for an hour."] }), undefined);
});

test("an upcast scaled damage tag grows the roll whose dice it names, once per slot level", () => {
  const rolls = spellRollsOf({
    name: "Sample Fireball",
    source: "AAA",
    entries: ["Each creature takes {@damage 8d6} fire damage on a failed save."],
    entriesHigherLevel: higher("The damage increases by {@scaledamage 8d6|3-9|1d6} for each slot level above 3rd."),
  });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "8d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }]);
});

test("a scaled dice tag with a list of levels grows the roll once per step of the list", () => {
  const rolls = spellRollsOf({
    name: "Sample Restore",
    source: "AAA",
    miscTags: ["HL"],
    entries: ["The target regains {@dice 1d8} hit points."],
    entriesHigherLevel: higher("The healing increases by {@scaledice 1d8|2,4,6,8|1d8} for every two slot levels above 1st."),
  });
  assert.deepStrictEqual(rolls, [{ kind: "healing", dice: "1d8", perSlot: { dice: "1d8", every: 2 } }]);
});

test("an upcast that adds a flat number, with no tag, adds no per-slot dice", () => {
  const rolls = spellRollsOf({
    name: "Sample Shield",
    source: "AAA",
    entries: ["The target takes {@damage 2d6} force damage."],
    entriesHigherLevel: higher("Each slot level above 1st adds one more target."),
  });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "2d6", type: "force" }]);
});

test("a scaled tag gives its growth to the first roll with the same dice", () => {
  const rolls = spellRollsOf({
    name: "Sample Twin",
    source: "AAA",
    entries: ["The target takes {@damage 2d6} fire damage. It also takes {@damage 2d6} cold damage."],
    entriesHigherLevel: higher("The damage increases by {@scaledamage 2d6|1-9|1d6} for each slot level above 1st."),
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "2d6", type: "fire", perSlot: { dice: "1d6", every: 1 } },
    { kind: "damage", dice: "2d6", type: "cold" },
  ]);
});

test("identical dice of the same kind and type appear once", () => {
  const rolls = spellRollsOf({
    name: "Sample Repeat",
    source: "AAA",
    entries: ["The target takes {@damage 1d6} acid damage. Later it takes {@damage 1d6} acid damage again."],
  });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "1d6", type: "acid" }]);
});

test("a semicolon in a scaled base grows each roll it lists", () => {
  const rolls = spellRollsOf({
    name: "Sample Arrow",
    source: "AAA",
    entries: ["The target takes {@damage 4d4} acid damage, then {@damage 2d4} acid damage."],
    entriesHigherLevel: higher("The damage increases by {@scaledamage 4d4;2d4|2-9|1d4} for each slot level above 2nd."),
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "4d4", type: "acid", perSlot: { dice: "1d4", every: 1 } },
    { kind: "damage", dice: "2d4", type: "acid", perSlot: { dice: "1d4", every: 1 } },
  ]);
});

test("cantrip scaling gives the rolls by character level, typed by its label, and the prose repeating them adds nothing", () => {
  const rolls = spellRollsOf({
    name: "Sample Spark",
    source: "AAA",
    entries: ["The target takes {@damage 1d6} cold damage. Its damage grows as you rise in level."],
    scalingLevelDice: { label: "cold damage", scaling: { "1": "1d6", "5": "2d6", "11": "3d6", "17": "4d6" } },
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "1d6", type: "cold", cantrip: { 1: "1d6", 5: "2d6", 11: "3d6", 17: "4d6" } },
  ]);
});

test("cantrip scaling given as two sets gives two rolls", () => {
  const rolls = spellRollsOf({
    name: "Sample Lash",
    source: "AAA",
    entries: ["The target takes {@damage 1d8} necrotic damage."],
    scalingLevelDice: [
      { label: "necrotic damage", scaling: { "1": "1d8", "5": "2d8" } },
      { label: "necrotic damage to wounded creature", scaling: { "5": "1d12", "11": "2d12" } },
    ],
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "1d8", type: "necrotic", cantrip: { 1: "1d8", 5: "2d8" } },
    { kind: "damage", dice: "1d12", type: "necrotic", cantrip: { 5: "1d12", 11: "2d12" } },
  ]);
});

test("a cantrip level that is only the spellcasting modifier sets addModifier and leaves that level out of the dice", () => {
  const rolls = spellRollsOf({
    name: "Sample Flame Blade",
    source: "AAA",
    entries: ["The second creature takes fire damage equal to your spellcasting ability modifier."],
    scalingLevelDice: {
      label: "fire damage",
      scaling: { "1": "{{spellcasting_mod}}", "5": "1d8 + {{spellcasting_mod}}", "11": "2d8 + {{spellcasting_mod}}" },
    },
  });
  assert.deepStrictEqual(rolls, [
    { kind: "damage", dice: "1d8", type: "fire", cantrip: { 5: "1d8", 11: "2d8" }, addModifier: true },
  ]);
});

test("a reviewed override names the one roll a spell makes, whatever the extractor reads from the tags", () => {
  // The name is the reviewed spell's; the sentence and the second cantrip set are invented.
  const rolls = spellRollsOf({
    name: "Toll the Dead",
    source: "XGE",
    entries: ["The target takes {@damage 1d8} necrotic damage, or {@damage 1d12} if it is hurt."],
    scalingLevelDice: [
      { label: "necrotic damage", scaling: { "1": "1d8", "5": "2d8" } },
      { label: "necrotic damage", scaling: { "1": "1d12", "5": "2d12" } },
    ],
  });
  assert.deepStrictEqual(rolls, TOLL_THE_DEAD_ROLLS);
});

const TOLL_THE_DEAD_ROLLS = [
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

test("Toll the Dead's two dice are alternatives labelled by the target's hit points, in both sources", () => {
  const raw = { name: "Toll the Dead", entries: ["Sample sentence with {@damage 1d8} in it."] };
  assert.deepStrictEqual(spellRollsOf({ ...raw, source: "XGE" }), TOLL_THE_DEAD_ROLLS);
  assert.deepStrictEqual(spellRollsOf({ ...raw, source: "XPHB" }), TOLL_THE_DEAD_ROLLS);
});

test("Storm of Vengeance's PHB copy rolls the cloud's 2d6 thunder when it appears, as the 2024 copy does", () => {
  const rolls = spellRollsOf({
    name: "Storm of Vengeance",
    source: "PHB",
    entries: ["Sample sentence with {@damage 2d6} and {@damage 1d6} in it."],
  });
  assert.deepStrictEqual(rolls, [{ kind: "damage", dice: "2d6", type: "thunder" }]);
});

// The 2024 (XPHB) copies of the reviewed spells, each read from an invented sentence with two dice tags, so the
// extractor would give two pools. The expected Rolls are literal: the reviewed ones for each spell.
const XPHB_ROLLS: [name: string, expected: unknown][] = [
  ["Call Lightning", [{ kind: "damage", dice: "3d10", type: "lightning", perSlot: { dice: "1d10", every: 1 } }]],
  ["Delayed Blast Fireball", [{ kind: "damage", dice: "12d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }]],
  ["Storm of Vengeance", [{ kind: "damage", dice: "2d6", type: "thunder" }]],
  ["Toll the Dead", TOLL_THE_DEAD_ROLLS],
  ["Spirit Guardians", undefined],
  ["Fire Shield", undefined],
  ["Prismatic Spray", undefined],
  ["Prismatic Wall", undefined],
  ["Forbiddance", undefined],
  ["Glyph of Warding", undefined],
  ["Alter Self", undefined],
  ["Dimension Door", undefined],
  ["Meld into Stone", undefined],
  ["Teleport", undefined],
  ["Contact Other Plane", undefined],
  ["Mordenkainen's Faithful Hound", undefined],
  ["Wish", undefined],
  ["Geas", undefined],
];

test("the 2024 copy of each reviewed spell gives the Rolls its 2014 copy gives", () => {
  for (const [name, expected] of XPHB_ROLLS) {
    const raw = {
      name,
      source: "XPHB",
      entries: ["Sample sentence with {@damage 2d6} and {@damage 1d6} in it."],
    };
    assert.deepStrictEqual(spellRollsOf(raw), expected, name);
  }
});

test("scrapeSpells gives each spell its rolls, and a spell without dice carries no rolls field", async () => {
  const client = {
    fetchJson: async (endpoint: string) => {
      if (endpoint === "data/spells/index.json") return { AAA: "spells-aaa.json" };
      if (endpoint === "data/spells/spells-aaa.json") {
        return {
          spell: [
            {
              name: "Sample Blast",
              source: "AAA",
              level: 3,
              school: "V",
              time: [{ number: 1, unit: "action" }],
              range: { type: "point", distance: { type: "feet", amount: 60 } },
              components: { v: true, s: true },
              duration: [{ type: "instant" }],
              entries: ["The target takes {@damage 3d6} thunder damage."],
            },
            {
              name: "Sample Glow",
              source: "AAA",
              level: 0,
              school: "E",
              time: [{ number: 1, unit: "action" }],
              range: { type: "point", distance: { type: "self" } },
              components: { v: true },
              duration: [{ type: "instant" }],
              entries: ["A light shines for an hour."],
            },
          ],
        };
      }
      if (endpoint === "data/spells/sources.json") return {};
      throw new Error(`unexpected endpoint ${endpoint}`);
    },
  } as unknown as ToolsClient;

  const spells = await scrapeSpells(client);
  const blast = spells.find((s) => s.name === "Sample Blast");
  const glow = spells.find((s) => s.name === "Sample Glow");
  assert.deepStrictEqual(blast?.rolls, [{ kind: "damage", dice: "3d6", type: "thunder" }]);
  assert.equal("rolls" in (glow ?? {}), false);
});
