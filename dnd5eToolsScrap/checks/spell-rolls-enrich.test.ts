import { test } from "node:test";
import assert from "node:assert/strict";
import { enrichSpellRolls } from "../src/grants/enrich.ts";
import { spellKey } from "../src/scrapers/spells.ts";
import type { SpellRoll } from "../src/types/models.ts";

// Every name and sentence in this file is invented. The tracked spells file uses the canonical format: JSON.stringify with
// two-space indent and no trailing newline. The enrichment writes each spell's Rolls from the rolls map, placed after the
// spell's attack-roll kinds and before its SRD name and raw entries, as the scraper orders its fields.

function canonical(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

const blastRolls: SpellRoll[] = [{ kind: "damage", dice: "2d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }];

const spells = [
  { name: "Sample Blast", source: "AAA", level: 0, spellAttack: ["R"], rawEntries: ["Placeholder text."] },
  { name: "Sample Glow", source: "AAA", level: 0, rawEntries: ["Placeholder text."] },
  { name: "Sample Ward", source: "AAA", level: 1, srdName: "Sample Shield", rawEntries: ["Placeholder text."] },
];
const original = canonical(spells);
const rolls = new Map([[spellKey("Sample Blast", "AAA"), blastRolls]]);

test("a spell with rolls gets them after its attack kinds and before its raw entries, and a spell without rolls gets none", () => {
  const [blast, glow] = JSON.parse(enrichSpellRolls(original, rolls));
  assert.deepEqual(blast.rolls, blastRolls);
  assert.deepEqual(Object.keys(blast), ["name", "source", "level", "spellAttack", "rolls", "rawEntries"]);
  assert.equal("rolls" in glow, false);
});

test("rolls sit before the SRD name of a record that has one, and after its attack kinds", () => {
  const ward = JSON.parse(enrichSpellRolls(original, new Map([[spellKey("Sample Ward", "AAA"), blastRolls]])))[2];
  assert.deepEqual(Object.keys(ward), ["name", "source", "level", "rolls", "srdName", "rawEntries"]);
});

test("enriching twice changes nothing the second time", () => {
  const once = enrichSpellRolls(original, rolls);
  assert.equal(enrichSpellRolls(once, rolls), once);
});

test("a spell that no longer rolls loses its rolls on the next enrichment, and nothing else changes", () => {
  const withRolls = enrichSpellRolls(original, rolls);
  assert.equal(enrichSpellRolls(withRolls, new Map()), original);
});

test("changed dice replace the rolls the file holds, without a second field", () => {
  const withRolls = enrichSpellRolls(original, rolls);
  const changed = new Map([[spellKey("Sample Blast", "AAA"), [{ kind: "damage" as const, dice: "3d6" }]]]);
  const [blast] = JSON.parse(enrichSpellRolls(withRolls, changed));
  assert.deepEqual(blast.rolls, [{ kind: "damage", dice: "3d6" }]);
  assert.equal(enrichSpellRolls(withRolls, changed).split('"rolls"').length - 1, 1);
});
