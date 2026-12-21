import { test } from "node:test";
import assert from "node:assert/strict";
import { getSpellSlotLedger } from "../src/rules/characterSpells.ts";
import {
  applyCast,
  applyConcentratingCast,
  arcanumOffer,
  atWillOffer,
  castOffer,
  innateOffer,
  wildShapeCastBlock,
  type CastOffer,
} from "../src/rules/spellCast.ts";
import { integratedTestCompendium, makeChar } from "./testUtils.ts";
import type { Character } from "../src/types/character.ts";

const compendium = integratedTestCompendium();

function spell(name: string) {
  const found = compendium.findSpell(name);
  assert.ok(found, `${name} is in the catalog`);
  return found;
}

const wizard3: Character = makeChar({
  classes: [{ className: "Wizard", source: "PHB", level: 3 }],
});

// Wizard 3 spellcasting and Warlock 3 pact magic together: standard level 2 slots and two level 2 pact slots.
const wizard3Warlock3: Character = makeChar({
  classes: [
    { className: "Wizard", source: "PHB", level: 3 },
    { className: "Warlock", source: "PHB", level: 3 },
  ],
});

function offerFor(character: Character, name: string, spellSaveDc = 13): CastOffer {
  const data = spell(name);
  return castOffer(getSpellSlotLedger(character), data, { spellSaveDc });
}

const bless = spell("Bless");
const blessRow = { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1, details: bless };
const slotsUsed = (character: Character, level: number) =>
  getSpellSlotLedger(character).standardSlots.find((slot) => slot.level === level)?.used ?? 0;

test("a concentration cast records the spell, its owner and the slot level it was cast at", () => {
  const cast = applyConcentratingCast(wizard3, { kind: "slot", level: 2 }, blessRow);
  assert.deepEqual(cast.concentration, { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 2 });
  assert.equal(slotsUsed(cast, 2), 1);
});

test("a concentration cantrip starts concentration at its own level and spends no slot", () => {
  const cantrip = {
    name: "Glow Lantern",
    source: "Invented",
    ownerKey: "Wizard__PHB",
    level: 0,
    details: { concentration: true },
  };
  const cast = applyConcentratingCast(wizard3, null, cantrip);
  assert.deepEqual(cast.concentration, { name: "Glow Lantern", source: "Invented", ownerKey: "Wizard__PHB", level: 0 });
  assert.deepEqual(getSpellSlotLedger(cast).standardSlots, getSpellSlotLedger(wizard3).standardSlots);
});

test("a spell that is not a concentration spell leaves the held concentration alone", () => {
  const held = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 5 }],
    concentration: { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 },
  });
  const fireball = { name: "Fireball", source: "PHB", ownerKey: "Wizard__PHB", level: 3, details: spell("Fireball") };
  const cast = applyConcentratingCast(held, { kind: "slot", level: 3 }, fireball);
  assert.deepEqual(cast.concentration, held.concentration);
  assert.equal(slotsUsed(cast, 3), 1);
});

test("a levelled spell offers each free slot level at or above its level, lowest first", () => {
  assert.deepEqual(offerFor(wizard3, "Burning Hands"), {
    state: "spend",
    options: [
      { kind: "slot", level: 1 },
      { kind: "slot", level: 2 },
    ],
    save: { ability: "DEX", dc: 13 },
  });

  const level1Empty = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 3 }],
    usedSpellSlots: { 1: 4 },
  });
  const remaining = offerFor(level1Empty, "Burning Hands");
  assert.deepEqual(remaining.state === "spend" ? remaining.options : [], [{ kind: "slot", level: 2 }]);
});

test("a spell with no At Higher Levels text gets one option: the lowest free slot at or above its level", () => {
  const identify = spell("Identify");
  assert.equal(identify.higherLevels, null);
  assert.deepEqual(offerFor(wizard3, "Identify"), {
    state: "spend",
    options: [{ kind: "slot", level: 1 }],
    save: null,
  });

  const level1Empty = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 3 }],
    usedSpellSlots: { 1: 4 },
  });
  assert.deepEqual(offerFor(level1Empty, "Identify"), {
    state: "spend",
    options: [{ kind: "slot", level: 2 }],
    save: null,
  });
});

test("a blank At Higher Levels text counts as none", () => {
  const offer = castOffer(getSpellSlotLedger(wizard3), { level: 1, higherLevels: "   " }, { spellSaveDc: 13 });
  assert.deepEqual(offer, { state: "spend", options: [{ kind: "slot", level: 1 }], save: null });
});

test("a spell with At Higher Levels text keeps every free level, lowest first", () => {
  const offer = castOffer(
    getSpellSlotLedger(wizard3),
    { level: 1, higherLevels: "When you cast this spell using a spell slot of 2nd level or higher, it grows." },
    { spellSaveDc: 13 },
  );
  assert.deepEqual(offer, {
    state: "spend",
    options: [
      { kind: "slot", level: 1 },
      { kind: "slot", level: 2 },
    ],
    save: null,
  });
});

test("a spell with no At Higher Levels text offers the pact slot before a standard slot at the same level", () => {
  const offer = castOffer(getSpellSlotLedger(wizard3Warlock3), { level: 2, higherLevels: null }, { spellSaveDc: 13 });
  assert.deepEqual(offer, { state: "spend", options: [{ kind: "pact", level: 2 }], save: null });
});

test("at one level a pact slot is offered before a standard slot", () => {
  const offer = offerFor(wizard3Warlock3, "Hold Person");
  assert.equal(offer.state, "spend");
  assert.deepEqual(offer.state === "spend" ? offer.options : [], [
    { kind: "pact", level: 2 },
    { kind: "slot", level: 2 },
  ]);
});

test("a cantrip is free, with no slot and no options", () => {
  assert.deepEqual(offerFor(wizard3, "Mage Hand"), { state: "free", save: null });
});

test("a cantrip that calls for a save reports the owner's DC and ability", () => {
  assert.deepEqual(offerFor(wizard3, "Sacred Flame", 15), {
    state: "free",
    save: { ability: "DEX", dc: 15 },
  });
});

test("with no free slot at or above the spell's level, Cast is blocked with one line", () => {
  assert.deepEqual(offerFor(wizard3, "Fireball"), {
    state: "blocked",
    reason: "No 3rd-level or higher slots",
    save: { ability: "DEX", dc: 13 },
  });

  const pactSpent = makeChar({
    classes: [{ className: "Warlock", source: "PHB", level: 3 }],
    pactSlotsUsed: 2,
  });
  assert.deepEqual(offerFor(pactSpent, "Hold Person"), {
    state: "blocked",
    reason: "No 2nd-level or higher slots",
    save: { ability: "WIS", dc: 13 },
  });
});

test("applying a standard slot spends exactly one slot of that level", () => {
  const before = getSpellSlotLedger(wizard3);
  const after = getSpellSlotLedger(applyCast(wizard3, { kind: "slot", level: 1 }));
  assert.equal(after.standardSlots.find((s) => s.level === 1)?.used, 1);
  assert.equal(after.standardSlots.find((s) => s.level === 2)?.used, before.standardSlots.find((s) => s.level === 2)?.used);
  assert.equal(after.standardSlots.find((s) => s.level === 1)?.remaining, 3);
});

test("applying a pact slot spends exactly one pact slot and leaves standard slots alone", () => {
  const before = getSpellSlotLedger(wizard3Warlock3);
  const after = getSpellSlotLedger(applyCast(wizard3Warlock3, { kind: "pact", level: 2 }));
  assert.equal(after.pactSlots?.used, 1);
  assert.equal(after.pactSlots?.remaining, 1);
  assert.deepEqual(after.standardSlots, before.standardSlots);
});

test("once the pact slots are spent the offer falls back to a standard slot", () => {
  const once = applyCast(wizard3Warlock3, { kind: "pact", level: 2 });
  const twice = applyCast(once, { kind: "pact", level: 2 });
  assert.equal(getSpellSlotLedger(twice).pactSlots?.remaining, 0);
  assert.deepEqual(offerFor(twice, "Hold Person"), {
    state: "spend",
    options: [{ kind: "slot", level: 2 }],
    save: { ability: "WIS", dc: 13 },
  });
});

test("spending the last level 3 slot leaves Fireball blocked with its reason", () => {
  const wizard5 = makeChar({ classes: [{ className: "Wizard", source: "PHB", level: 5 }] });
  const oneLeft = applyCast(wizard5, { kind: "slot", level: 3 });
  assert.equal(offerFor(oneLeft, "Fireball").state, "spend");
  const none = applyCast(oneLeft, { kind: "slot", level: 3 });
  assert.deepEqual(offerFor(none, "Fireball"), {
    state: "blocked",
    reason: "No 3rd-level or higher slots",
    save: { ability: "DEX", dc: 13 },
  });
});

const WILD_SHAPE = "Can't cast in Wild Shape";

const shaped = (classes: Character["classes"]): Character =>
  makeChar({
    classes,
    activeWildShape: { name: "Brown Bear", source: "MM", currentHp: 34, maxHp: 34, ac: 11 },
  });

test("wildShapeCastBlock blocks every cast while a Wild Shape is active, except a druid spell at Druid 18", () => {
  const cases: { name: string; character: Character; druidSpell: boolean; expected: string | null }[] = [
    {
      name: "no Wild Shape: nothing is blocked",
      character: makeChar({ classes: [{ className: "Druid", source: "PHB", level: 5 }] }),
      druidSpell: true,
      expected: null,
    },
    {
      name: "a Wild Shape blocks a druid spell below Druid 18",
      character: shaped([{ className: "Druid", source: "PHB", level: 17 }]),
      druidSpell: true,
      expected: WILD_SHAPE,
    },
    {
      name: "a Druid 18 casts a druid spell in Wild Shape (Beast Spells)",
      character: shaped([{ className: "Druid", source: "PHB", level: 18 }]),
      druidSpell: true,
      expected: null,
    },
    {
      name: "a Druid 18 cannot cast a spell from another source in Wild Shape",
      character: shaped([{ className: "Druid", source: "PHB", level: 18 }]),
      druidSpell: false,
      expected: WILD_SHAPE,
    },
    {
      name: "a Druid 18 / Wizard 1 still blocks a Wizard spell, though total level is 19",
      character: shaped([
        { className: "Druid", source: "PHB", level: 18 },
        { className: "Wizard", source: "PHB", level: 1 },
      ]),
      druidSpell: false,
      expected: WILD_SHAPE,
    },
    {
      name: "a Wizard 20 gets no Beast Spells: the total level does not count",
      character: shaped([{ className: "Wizard", source: "PHB", level: 20 }]),
      druidSpell: false,
      expected: WILD_SHAPE,
    },
  ];
  for (const c of cases) {
    const druidLevel = c.character.classes.find((k) => k.className === "Druid")?.level ?? 0;
    assert.equal(
      wildShapeCastBlock(c.character, { druidSpell: c.druidSpell, druidLevel }),
      c.expected,
      c.name,
    );
  }
});

test("a restriction given to castOffer blocks a cantrip and a levelled spell with the reason, keeping the save", () => {
  const ledger = getSpellSlotLedger(wizard3);
  assert.deepEqual(castOffer(ledger, spell("Mage Hand"), { spellSaveDc: 13 }, WILD_SHAPE), {
    state: "blocked",
    reason: WILD_SHAPE,
    save: null,
  });
  assert.deepEqual(castOffer(ledger, spell("Burning Hands"), { spellSaveDc: 13 }, WILD_SHAPE), {
    state: "blocked",
    reason: WILD_SHAPE,
    save: { ability: "DEX", dc: 13 },
  });
});

test("the Wild Shape block wins over an empty ledger", () => {
  const spent = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 5 }],
    usedSpellSlots: { 1: 4, 2: 3, 3: 2 },
    activeWildShape: { name: "Brown Bear", source: "MM", currentHp: 34, maxHp: 34, ac: 11 },
  });
  const reason = wildShapeCastBlock(spent, { druidSpell: false, druidLevel: 0 });
  assert.deepEqual(castOffer(getSpellSlotLedger(spent), spell("Fireball"), { spellSaveDc: 13 }, reason), {
    state: "blocked",
    reason: WILD_SHAPE,
    save: { ability: "DEX", dc: 13 },
  });
});

// Mystic Arcanum: one use per Long Rest at the tier's spell level, owned by the Warlock.
const arcanumSpell = { level: 6, savingThrows: ["dexterity"] };
const arcanumTier = (isSpent: boolean) => ({ spellLevel: 6, isSpent });

test("an available Mystic Arcanum offers its one use at the tier's spell level, with the Warlock's DC", () => {
  assert.deepEqual(arcanumOffer(arcanumTier(false), arcanumSpell, { spellSaveDc: 16 }), {
    state: "spend",
    options: [{ kind: "arcanum", level: 6 }],
    save: { ability: "DEX", dc: 16 },
  });
});

test("a spent Mystic Arcanum is blocked with the reason Used", () => {
  assert.deepEqual(arcanumOffer(arcanumTier(true), arcanumSpell, { spellSaveDc: 16 }), {
    state: "blocked",
    reason: "Used",
    save: { ability: "DEX", dc: 16 },
  });
});

test("Wild Shape blocks an available Mystic Arcanum with the Wild Shape reason", () => {
  assert.deepEqual(arcanumOffer(arcanumTier(false), arcanumSpell, { spellSaveDc: 16 }, WILD_SHAPE), {
    state: "blocked",
    reason: WILD_SHAPE,
    save: { ability: "DEX", dc: 16 },
  });
});

test("applying a Mystic Arcanum option marks its tier spent and spends no slot", () => {
  const warlock11 = makeChar({
    classes: [{ className: "Warlock", source: "PHB", level: 11 }],
    usedSpellSlots: { 5: 1 },
  });
  const cast = applyCast(warlock11, { kind: "arcanum", level: 6 });
  assert.equal(cast.mysticArcanumSpent?.[6], true);
  assert.deepEqual(cast.usedSpellSlots, warlock11.usedSpellSlots);
});

// At-will invocation spells cost nothing, whatever their level: a free cast, blocked only in Wild Shape.
test("an at-will spell is free at any level, and Wild Shape blocks it with the Wild Shape reason", () => {
  const holdMonster = { level: 5, savingThrows: ["wisdom"] };
  assert.deepEqual(atWillOffer(holdMonster, { spellSaveDc: 14 }), {
    state: "free",
    save: { ability: "WIS", dc: 14 },
  });
  assert.deepEqual(atWillOffer(holdMonster, { spellSaveDc: 14 }, WILD_SHAPE), {
    state: "blocked",
    reason: WILD_SHAPE,
    save: { ability: "WIS", dc: 14 },
  });
});

// Innate Magic: a cantrip or a spell with no use counter is free. One with a counter spends its use, at the level the
// entry casts it at (a grant can cast above the spell's own level).
const veilEntry = { name: "Sample Veil", level: 2, resourceCounterId: "innate_veil", maxUses: 1 };
const veilDetails = { savingThrows: ["dexterity"] };
const innateOwner = { spellSaveDc: 12 };

test("an innate cantrip or spell with no use counter is free, with the source's save", () => {
  assert.deepEqual(innateOffer({ name: "Sample Ember", level: 0 }, 1, { savingThrows: ["dexterity"] }, innateOwner), {
    state: "free",
    save: { ability: "DEX", dc: 12 },
  });
});

test("an innate spell with a use spends it at the level its entry casts it at", () => {
  assert.deepEqual(innateOffer({ ...veilEntry, level: 3 }, 1, veilDetails, innateOwner), {
    state: "spend",
    options: [{ kind: "use", level: 3, use: { name: "Sample Veil", resourceCounterId: "innate_veil", maxUses: 1 } }],
    save: { ability: "DEX", dc: 12 },
  });
});

test("an innate spell whose use is spent is blocked with the reason Used", () => {
  assert.deepEqual(innateOffer(veilEntry, 0, veilDetails, innateOwner), {
    state: "blocked",
    reason: "Used",
    save: { ability: "DEX", dc: 12 },
  });
});

test("Wild Shape blocks an innate spell, free or counted", () => {
  assert.equal(innateOffer({ name: "Sample Ember", level: 0 }, 1, {}, innateOwner, WILD_SHAPE).state, "blocked");
  assert.equal(innateOffer(veilEntry, 1, {}, innateOwner, WILD_SHAPE).state, "blocked");
});

test("applying an innate use spends that counter, names it for the Innate spell, and spends no slot", () => {
  const offer = innateOffer(veilEntry, 1, veilDetails, innateOwner);
  assert.equal(offer.state, "spend");
  const option = offer.state === "spend" ? offer.options[0] : null;
  assert.ok(option);
  const cast = applyCast(wizard3, option);
  assert.equal(cast.resourceCounters?.innate_veil?.current, 0);
  assert.equal(cast.resourceCounters?.innate_veil?.name, "Innate: Sample Veil");
  assert.deepEqual(cast.usedSpellSlots, wizard3.usedSpellSlots);
});
