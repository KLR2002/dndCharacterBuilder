import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// The SRD Baseline's spells, as the tracked file holds them (ADR 0028, AC-2). Every SRD spell whose text carries dice
// has its Rolls, except the spells listed below, whose dice are not rolled when the spell is cast.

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

test("every SRD spell whose text carries dice rolls, except the reviewed exceptions", () => {
  const withDice = spells
    .filter((spell) => /\b\d+d\d+\b/.test(`${spell.description} ${spell.higherLevels ?? ""}`))
    .map((spell) => spell.name)
    .filter((name) => !byName.get(name)?.rolls)
    .sort();
  assert.deepEqual(withDice, [...EXCEPTIONS].sort());
});

/**
 * SRD spells with dice in their text that the sheet does not roll. Each is reviewed; a new one must be added here with its reason.
 * Color Spray and Sleep roll a hit point pool, Control Weather and Time Stop roll a duration, and the Animate Objects dice
 * belong to the summoned objects' attacks.
 */
const EXCEPTIONS = ["Animate Objects", "Color Spray", "Control Weather", "Sleep", "Time Stop"];
