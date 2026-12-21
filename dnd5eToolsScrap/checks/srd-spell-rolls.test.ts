import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// The SRD Baseline's spells, as the tracked file holds them (ADR 0028, AC-2). Every SRD spell whose text carries dice
// has its Rolls, except the spells listed in EXCEPTIONS, whose dice are not rolled when the spell is cast.

const text = fs.readFileSync(fileURLToPath(new URL("../../src/data/spells.json", import.meta.url)), "utf8");
const spells = JSON.parse(text) as { name: string; description: string; higherLevels: string | null; rolls?: { kind: string; dice: string; type?: string; perSlot?: unknown; addModifier?: boolean }[] }[];
const byName = new Map(spells.map((spell) => [spell.name, spell]));

test("Fireball carries its eight dice of fire damage and its upcast", () => {
  assert.deepEqual(byName.get("Fireball")?.rolls, [{ kind: "damage", dice: "8d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }]);
});

test("Cure Wounds carries its healing dice, the spellcasting modifier, and its upcast of one more die per slot level", () => {
  assert.deepEqual(byName.get("Cure Wounds")?.rolls, [{ kind: "healing", dice: "1d8", addModifier: true, perSlot: { dice: "1d8", every: 1 } }]);
});

test("a renamed SRD spell carries the rolls of its source record", () => {
  assert.equal(byName.get("Acid Arrow")?.rolls?.[0]?.dice, "4d4");
});

// Literal expectations for the reviewed spells, written out from each spell's text rather than read back from the
// extractor. Acid Arrow rolls its hit and its delayed damage, both growing per slot level.
test("the reviewed SRD spells carry the Rolls their text makes when cast", () => {
  const expected: Record<string, unknown> = {
    "Acid Arrow": [
      { kind: "damage", dice: "4d4", type: "acid", perSlot: { dice: "1d4", every: 1 } },
      { kind: "damage", dice: "2d4", type: "acid", perSlot: { dice: "1d4", every: 1 } },
    ],
    "Call Lightning": [{ kind: "damage", dice: "3d10", type: "lightning", perSlot: { dice: "1d10", every: 1 } }],
    "Delayed Blast Fireball": [{ kind: "damage", dice: "12d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }],
    "False Life": [{ kind: "tempHp", dice: "1d4 + 4" }],
    Reincarnate: undefined,
    "Spirit Guardians": undefined,
    "Fire Shield": undefined,
    "Prismatic Spray": undefined,
    "Prismatic Wall": undefined,
    "Storm of Vengeance": undefined,
    Forbiddance: undefined,
    "Glyph of Warding": undefined,
    "Alter Self": undefined,
    "Dimension Door": undefined,
    "Meld into Stone": undefined,
    Teleport: undefined,
    "Contact Other Plane": undefined,
    "Faithful Hound": undefined,
    Wish: undefined,
    Geas: undefined,
  };
  for (const [name, rolls] of Object.entries(expected)) {
    assert.deepEqual(byName.get(name)?.rolls, rolls, name);
  }
});

test("every SRD spell whose text carries dice rolls, except the reviewed exceptions", () => {
  const withDice = spells
    .filter((spell) => /\b\d+d\d+\b/.test(`${spell.description} ${spell.higherLevels ?? ""}`))
    .map((spell) => spell.name)
    .filter((name) => !byName.get(name)?.rolls)
    .sort();
  assert.deepEqual(withDice, Object.keys(EXCEPTIONS).sort());
});

/**
 * SRD spells with dice in their text that the sheet does not roll. Each is reviewed; a new one must be added here with its reason.
 */
const EXCEPTIONS: Record<string, string> = {
  "Animate Objects": "the dice belong to the summoned objects' attacks",
  "Color Spray": "rolls a hit point pool",
  "Control Weather": "rolls a duration",
  Sleep: "rolls a hit point pool",
  "Time Stop": "rolls a duration",
  "Spirit Guardians": "the caster picks radiant or necrotic damage, so no one set of dice is rolled",
  "Fire Shield": "the caster picks a warm or a chill shield, so no one set of dice is rolled",
  "Prismatic Spray": "a d8 picks one ray, so no one set of dice is rolled",
  "Prismatic Wall": "its layers are passed through or destroyed, not rolled when cast",
  "Storm of Vengeance": "its rounds roll on later turns, not when cast",
  Forbiddance: "its damage is rolled when a chosen creature enters, and the caster picks the type",
  "Glyph of Warding": "its damage is rolled when the glyph triggers, and the caster picks the type",
  "Alter Self": "the caster picks one option, so no one set of dice is rolled",
  "Dimension Door": "its damage is rolled only when the destination is occupied",
  "Meld into Stone": "its damage is rolled only when the stone expels the caster",
  Teleport: "its damage is rolled only on a mishap",
  "Contact Other Plane": "its damage is the caster's, on a failed save",
  "Faithful Hound": "its bite is rolled on later turns",
  Wish: "its dice are rolled on the DM's ruling, not when cast",
  Geas: "its damage is rolled when the creature disobeys",
};
