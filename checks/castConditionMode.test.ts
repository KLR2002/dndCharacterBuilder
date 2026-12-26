import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_BOOKS } from "../src/constants/books.ts";
import type { RollAndPublish } from "../src/rules/actionRolls.ts";
import type { RandomSource } from "../src/rules/dice.ts";
import type { RollLogEntryInput } from "../src/rules/rollLog.ts";
import { castRowRolls, spellCastables, type CastableSpell } from "../src/rules/spellPage.ts";
import type { Character } from "../src/types/character.ts";
import { inMemoryCompendium, loadTestCatalogs, makeChar } from "./testUtils.ts";

// A cast's Rolls follow the attack Condition Mode when the player taps Cast, and roll exactly the mode the
// player held for when a Cast's sheet or long-press chose one.

const compendium = inMemoryCompendium(loadTestCatalogs());
const catalogs = { compendium, activeBooks: ALL_BOOKS };

/** A random source with fixed faces, cycling: each die lands on the next queued face. */
function fixedFaces(faces: number[]): RandomSource {
  let index = 0;
  return (sides) => Math.min(sides, Math.max(1, faces[index++ % faces.length]));
}

/** The roll seam: runs `make` once with the given random source and records every input it publishes. */
function recordingSeam(entries: RollLogEntryInput[], random: RandomSource): RollAndPublish {
  return (make) => {
    const made = make(random);
    entries.push(...(Array.isArray(made) ? made : [made]));
    return made;
  };
}

function castRow(character: Character, name: string): CastableSpell {
  const row = spellCastables(character, catalogs).find((spell) => spell.name === name);
  assert.ok(row, `${name} is castable`);
  return row;
}

const wizard = (conditions: string[]): Character =>
  makeChar({
    id: "char_cast_mode_wizard",
    name: "Elowen",
    classes: [{ className: "Wizard", source: "PHB", level: 5 }],
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    knownSpells: [{ name: "Fire Bolt", source: "PHB", ownerKey: "Wizard__PHB" }],
    conditions,
  });

const cleric = (conditions: string[]): Character =>
  makeChar({
    id: "char_cast_mode_cleric",
    name: "Tamsin",
    classes: [{ className: "Cleric", source: "PHB", level: 5 }],
    baseAbilityScores: { str: 10, dex: 12, con: 12, int: 10, wis: 16, cha: 10 },
    knownSpells: [{ name: "Sacred Flame", source: "PHB", ownerKey: "Cleric__PHB" }],
    conditions,
  });

test("a plain Cast of a Prone caster's Fire Bolt keeps the lower of two d20s and names Prone", () => {
  const character = wizard(["Prone"]);
  const row = castRow(character, "Fire Bolt");
  const entries: RollLogEntryInput[] = [];
  castRowRolls(row, row.castLevel, { characterName: character.name, conditions: character.conditions }, recordingSeam(entries, fixedFaces([15, 4])));

  const attack = entries[0];
  assert.equal(attack.d20Mode, "disadvantage");
  assert.deepEqual(attack.roll.dice.map((die) => [die.face, die.dropped]), [[15, true], [4, false]]);
  assert.equal(attack.roll.total, 4 + attack.roll.modifier);
  assert.equal(attack.source, "Fire Bolt attack · Prone");
});

test("an explicit mode rolls exactly that mode and names no cause, even for a Prone caster", () => {
  const character = wizard(["Prone"]);
  const row = castRow(character, "Fire Bolt");

  // The sheet's Roll: one d20, the plain source.
  const roll: RollLogEntryInput[] = [];
  castRowRolls(row, row.castLevel, { characterName: character.name, conditions: character.conditions, mode: "none" }, recordingSeam(roll, fixedFaces([15, 4])));
  assert.equal(roll[0].roll.dice.length, 1);
  assert.equal(roll[0].d20Mode, "none");
  assert.equal(roll[0].source, "Fire Bolt attack");

  // The held Cast's Disadvantage: exactly that mode, no cause.
  const held: RollLogEntryInput[] = [];
  castRowRolls(row, row.castLevel, { characterName: character.name, conditions: character.conditions, mode: "disadvantage" }, recordingSeam(held, fixedFaces([15, 4])));
  assert.equal(held[0].d20Mode, "disadvantage");
  assert.equal(held[0].source, "Fire Bolt attack");
});

test("a plain Cast of an unaffected caster's Fire Bolt rolls one d20 with no cause", () => {
  const character = wizard([]);
  const row = castRow(character, "Fire Bolt");
  const entries: RollLogEntryInput[] = [];
  castRowRolls(row, row.castLevel, { characterName: character.name, conditions: character.conditions }, recordingSeam(entries, fixedFaces([15, 4])));
  assert.equal(entries[0].roll.dice.length, 1);
  assert.equal(entries[0].d20Mode, "none");
  assert.equal(entries[0].source, "Fire Bolt attack");
});

test("a save-only spell rolls no d20 for a Prone caster, so no mode or cause reaches the Rolls", () => {
  const character = cleric(["Prone"]);
  const row = castRow(character, "Sacred Flame");
  const entries: RollLogEntryInput[] = [];
  castRowRolls(row, row.castLevel, { characterName: character.name, conditions: character.conditions }, recordingSeam(entries, fixedFaces([3, 2])));
  assert.ok(entries.length > 0, "the spell still rolls its damage");
  assert.equal(entries.some((entry) => entry.d20Mode !== undefined), false);
  assert.equal(entries.some((entry) => entry.source.includes("attack")), false);
});
