import { ALL_BOOKS } from "../src/constants/books.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { applyCast } from "../src/rules/spellCast.ts";
import { castRowCharacter, spellPage } from "../src/rules/spellPage.ts";
import { toggleInnateSpellUse } from "../src/rules/characterSpells.ts";
import type { AsiSelection, CharacterClass , Character } from "../src/types/character.ts";
import type { CastOffer } from "../src/rules/spellCast.ts";
import { grantedSpellClasses, grantedSpellFeats, grantedSpellSpells } from "./grantedSpellsFixture.ts";
import { inMemoryCompendium, makeChar } from "./testUtils.ts";

// Innate Magic cast from its own cards. Every name is invented (checks/grantedSpellsFixture.ts).
const catalogs = {
  compendium: inMemoryCompendium({
    classes: grantedSpellClasses(),
    feats: grantedSpellFeats(),
    spells: grantedSpellSpells(),
  }),
  activeBooks: ALL_BOOKS,
};

const mage = (level: number): CharacterClass => ({ className: "Sample Mage", source: "TST", level });

const takenFeat = (featName: string, featAbility?: "int"): AsiSelection => ({
  level: 4,
  type: "feat",
  featName,
  featSource: "TST",
  ...(featAbility ? { featAbility } : {}),
});

const cinder: Character = makeChar({
  baseAbilityScores: { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 },
  classes: [mage(4)],
  asiSelections: [takenFeat("Sample Cinder", "int")],
});

function spellOf(character: Character, source: string, name: string) {
  const found = spellPage(character, catalogs).grantedCards
    .find((card) => card.title === source)
    ?.spells.find((spell) => spell.name === name);
  if (!found) throw new Error(`${name} is on the ${source} card`);
  return found;
}

const blockedReason = (offer: CastOffer | null) => (offer?.state === "blocked" ? offer.reason : undefined);

test("a feat's cantrip is cast free from its card, at its own level, and spends no use", () => {
  const ember = spellOf(cinder, "Sample Cinder", "Sample Ember");
  assert.equal(ember.castable.cast?.state, "free");
  assert.equal(ember.castable.castLevel, 0);
  assert.deepEqual(castRowCharacter(cinder, null, ember.castable).resourceCounters, cinder.resourceCounters);
});

test("a feat's daily spell is cast from its use at the level its entry casts it, and a second cast is blocked with Used", () => {
  const veil = spellOf(cinder, "Sample Cinder", "Sample Veil");
  assert.equal(veil.castable.cast?.state, "spend");
  const option = veil.castable.cast?.state === "spend" ? veil.castable.cast.options[0] : null;
  assert.ok(option);
  assert.equal(option.level, veil.level);

  const spent = applyCast(cinder, option);
  assert.equal(spent.resourceCounters?.[veil.resourceCounterId!]?.current, 0);
  assert.equal(blockedReason(spellOf(spent, "Sample Cinder", "Sample Veil").castable.cast), "Used");
});

test("the use tick stays editable: unticking it restores the use the cast spent", () => {
  const veil = spellOf(cinder, "Sample Cinder", "Sample Veil");
  const option = veil.castable.cast?.state === "spend" ? veil.castable.cast.options[0] : null;
  assert.ok(option);
  const spent = applyCast(cinder, option);
  const restored = toggleInnateSpellUse(spent, veil);
  assert.equal(restored.resourceCounters?.[veil.resourceCounterId!]?.current, 1);
});

test("Wild Shape blocks both an Innate cantrip and an Innate spell with a use", () => {
  const shaped: Character = { ...cinder, activeWildShape: { name: "Brown Bear", source: "MM", currentHp: 34, maxHp: 34, ac: 11 } };
  assert.equal(blockedReason(spellOf(shaped, "Sample Cinder", "Sample Ember").castable.cast), "Can't cast in Wild Shape");
  assert.equal(blockedReason(spellOf(shaped, "Sample Cinder", "Sample Veil").castable.cast), "Can't cast in Wild Shape");
});

test("Stunned blocks both Innate spells with its name, and a source whose ability is not picked reads Stunned", () => {
  const stunned: Character = { ...cinder, conditions: ["Stunned"] };
  assert.equal(blockedReason(spellOf(stunned, "Sample Cinder", "Sample Ember").castable.cast), "Stunned");
  assert.equal(blockedReason(spellOf(stunned, "Sample Cinder", "Sample Veil").castable.cast), "Stunned");
  const chooser = makeChar({ classes: [mage(4)], asiSelections: [takenFeat("Sample Chooser")], conditions: ["Stunned"] });
  assert.equal(blockedReason(spellOf(chooser, "Sample Chooser", "Sample Ember").castable.cast), "Stunned");
});

test("an Innate spell from a source whose casting ability is not picked is blocked with the reason it needs", () => {
  const chooser = makeChar({ classes: [mage(4)], asiSelections: [takenFeat("Sample Chooser")] });
  const ember = spellOf(chooser, "Sample Chooser", "Sample Ember");
  assert.equal(blockedReason(ember.castable.cast), "Casting ability not set");
});

test("an Innate spell rolls with its source's ability: the modifier and attack bonus of the source", () => {
  const ember = spellOf(cinder, "Sample Cinder", "Sample Ember");
  const card = spellPage(cinder, catalogs).grantedCards.find((c) => c.title === "Sample Cinder");
  assert.equal(ember.castable.castOwner.abilityModifier, 3);
  assert.equal(ember.castable.castOwner.attackBonus, card?.spellAttackBonus);
});
