import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_BOOKS } from "../src/constants/books.ts";
import { evaluateCharacter } from "../src/rules/characterEvaluation.ts";
import { castRowCharacter, spellCastables } from "../src/rules/spellPage.ts";
import { WILD_SHAPE_CAST_REASON } from "../src/rules/spellCast.ts";
import { getTacticalActionLedger, type TacticalSpellAttack } from "../src/rules/tacticalActions.ts";
import { getSpellSlotLedger } from "../src/rules/characterSpells.ts";
import { inMemoryCompendium, loadTestCatalogs, makeChar } from "./testUtils.ts";
import type { Character } from "../src/types/character.ts";

const compendium = inMemoryCompendium(loadTestCatalogs());
const catalogs = { compendium, activeBooks: ALL_BOOKS };

function actionsSpells(character: Character): TacticalSpellAttack[] {
  const evaluated = evaluateCharacter(character, catalogs);
  const castables = spellCastables(character, catalogs);
  return getTacticalActionLedger(character, evaluated, { ...catalogs, castables }).spellAttacks;
}

function entry(character: Character, name: string): TacticalSpellAttack {
  const found = actionsSpells(character).find((sp) => sp.name === name);
  assert.ok(found, `${name} is listed on the Actions tab`);
  return found;
}

const fireBoltWizard = (level: number): Character =>
  makeChar({
    classes: [{ className: "Wizard", source: "PHB", level }],
    knownSpells: [{ name: "Fire Bolt", source: "PHB", ownerKey: "Wizard__PHB" }],
  });

const burningHandsWizard = (extra: Partial<Character> = {}): Character =>
  makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 3 }],
    knownSpells: [
      { name: "Burning Hands", source: "PHB", ownerKey: "Wizard__PHB" },
      { name: "Magic Missile", source: "PHB", ownerKey: "Wizard__PHB" },
    ],
    preparedSpells: ["Burning Hands__PHB__Wizard__PHB", "Magic Missile__PHB__Wizard__PHB"],
    ...extra,
  });

test("a cantrip on the Actions ledger carries its free cast offer and its dice at the character's level", () => {
  const row = entry(fireBoltWizard(5), "Fire Bolt");
  assert.equal(row.castable?.cast?.state, "free");
  assert.equal(row.damage, "2d10 fire");
});

test("a prepared levelled spell with Rolls shows its dice at its own level, with a slot to spend", () => {
  const row = entry(burningHandsWizard(), "Burning Hands");
  assert.equal(row.damage, "3d6 fire");
  assert.equal(row.castable?.cast?.state, "spend");
});

test("Wild Shape blocks the cast offer of an Actions row with the Wild Shape reason", () => {
  const shaped = burningHandsWizard({
    activeWildShape: { name: "Brown Bear", source: "MM", currentHp: 34, maxHp: 34, ac: 11 },
  });
  const row = entry(shaped, "Burning Hands");
  assert.equal(row.castable?.cast?.state, "blocked");
  assert.equal(row.castable?.cast?.state === "blocked" ? row.castable.cast.reason : null, WILD_SHAPE_CAST_REASON);
});

test("a Stunned caster's spell rows show Cast blocked with Stunned, and their attack and damage still roll", () => {
  const stunnedFireBolt = entry({ ...fireBoltWizard(5), conditions: ["Stunned"] }, "Fire Bolt");
  const stunnedHands = entry({ ...burningHandsWizard(), conditions: ["Stunned"] }, "Burning Hands");
  const freeFireBolt = entry(fireBoltWizard(5), "Fire Bolt");
  const freeHands = entry(burningHandsWizard(), "Burning Hands");

  for (const row of [stunnedFireBolt, stunnedHands]) {
    assert.equal(row.castable?.cast?.state, "blocked", row.name);
    assert.equal(row.castable?.cast?.state === "blocked" ? row.castable.cast.reason : null, "Stunned", row.name);
  }
  assert.notEqual(freeFireBolt.attackBonus, undefined);
  assert.equal(stunnedFireBolt.attackBonus, freeFireBolt.attackBonus);
  assert.equal(stunnedFireBolt.damage, freeFireBolt.damage);
  assert.equal(stunnedHands.damage, freeHands.damage);
});

test("an Actions row's castable is the same row the Spells tab casts, so its cast spends a slot", () => {
  const character = burningHandsWizard();
  const row = entry(character, "Burning Hands");
  assert.ok(row.castable);
  const spent = castRowCharacter(character, { kind: "slot", level: 1 }, row.castable);
  const used = getSpellSlotLedger(spent).standardSlots.find((slot) => slot.level === 1)?.used ?? 0;
  assert.equal(used, 1);
});

test("a concentration spell cast from its castable starts concentration and spends its slot", () => {
  const character = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 3 }],
    knownSpells: [{ name: "Hold Person", source: "PHB", ownerKey: "Wizard__PHB" }],
    preparedSpells: ["Hold Person__PHB__Wizard__PHB"],
  });
  const holdPerson = spellCastables(character, catalogs).find((c) => c.name === "Hold Person");
  assert.ok(holdPerson);
  const cast = castRowCharacter(character, { kind: "slot", level: 2 }, holdPerson);
  assert.equal(cast.concentration?.name, "Hold Person");
  assert.equal(cast.concentration?.level, 2);
  assert.equal(getSpellSlotLedger(cast).standardSlots.find((slot) => slot.level === 2)?.used, 1);
});
