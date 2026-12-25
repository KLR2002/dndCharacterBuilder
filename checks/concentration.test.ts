import test from "node:test";
import assert from "node:assert/strict";
import type { Character } from "../src/types/character.ts";
import {
  activeConditionCount,
  concentrationLabel,
  conditionToggle,
  endConcentration,
  isConcentrating,
  isConcentrationName,
  replacedConcentration,
  startConcentration,
  stopConcentrationQuestion,
} from "../src/rules/concentration.ts";
import { makeChar } from "./testUtils.ts";

const apply = (character: Character, patch: Partial<Character>): Character => ({ ...character, ...patch });

test("a hand-picked concentration is held with no spell and is labelled plainly", () => {
  const held = apply(makeChar({ conditions: [] }), { concentration: startConcentration() });
  assert.equal(isConcentrating(held), true);
  assert.equal(concentrationLabel(held.concentration!), "Concentration");
});

test("a concentration that names a spell is labelled with the spell", () => {
  const bless = startConcentration({ name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 });
  assert.equal(concentrationLabel(bless), "Concentration (Bless)");
  assert.equal(bless.level, 1);
});

test("no concentration, or a cleared one, is not held", () => {
  assert.equal(isConcentrating(makeChar()), false);
  assert.equal(isConcentrating(makeChar({ concentration: null })), false);
  assert.equal(isConcentrating({ concentration: endConcentration() }), false);
});

test("picking Concentration in the picker starts it and leaves conditions untouched", () => {
  const before = makeChar({ conditions: ["Blinded"] });
  const after = apply(before, conditionToggle(before, "Concentration"));
  assert.equal(isConcentrating(after), true);
  assert.deepEqual(after.conditions, ["Blinded"]);
});

test("picking Concentration again ends it", () => {
  const started = apply(makeChar(), conditionToggle(makeChar(), "Concentration"));
  const ended = apply(started, conditionToggle(started, "Concentration"));
  assert.equal(isConcentrating(ended), false);
  assert.equal(ended.concentration, null);
});

test("the concentration name is matched in any case", () => {
  assert.equal(isConcentrationName("concentration"), true);
  assert.equal(isConcentrationName("CONCENTRATION"), true);
  assert.equal(isConcentrationName("Concentrate"), false);
  const after = apply(makeChar(), conditionToggle(makeChar(), "concentration"));
  assert.equal(isConcentrating(after), true);
});

test("other conditions toggle without touching a held concentration", () => {
  const held = makeChar({ conditions: [], concentration: startConcentration({ name: "Bless" }) });
  const blinded = apply(held, conditionToggle(held, "Blinded"));
  assert.deepEqual(blinded.conditions, ["Blinded"]);
  assert.deepEqual(blinded.concentration, held.concentration);
  const cleared = apply(blinded, conditionToggle(blinded, "Blinded"));
  assert.deepEqual(cleared.conditions, []);
  assert.equal(isConcentrating(cleared), true);
});

test("the active count includes a held concentration once", () => {
  assert.equal(activeConditionCount(makeChar({ conditions: ["Blinded"] })), 1);
  assert.equal(activeConditionCount(makeChar({ conditions: ["Blinded"], concentration: startConcentration() })), 2);
  assert.equal(activeConditionCount(makeChar({ conditions: [], concentration: startConcentration() })), 1);
});

test("a stray Concentration in conditions never counts twice", () => {
  const stray = makeChar({ conditions: ["Concentration"], concentration: startConcentration() });
  assert.equal(activeConditionCount(stray), 1);
});

test("Exhaustion counts once, whatever its level, and beside other conditions", () => {
  assert.equal(activeConditionCount(makeChar({ conditions: ["Exhaustion 2"] })), 1);
  assert.equal(activeConditionCount(makeChar({ conditions: ["Exhaustion 2", "Exhaustion 3"] })), 1);
  assert.equal(activeConditionCount(makeChar({ conditions: ["Blinded", "Exhaustion"] })), 2);
});

const concentrationSpell = { details: { concentration: true } };
const plainSpell = { details: { concentration: false } };

test("a concentration cast asks first while a spell is held, and the question names it", () => {
  const held = startConcentration({ name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 });
  const character = makeChar({ concentration: held });
  assert.deepEqual(replacedConcentration(character, concentrationSpell), held);
  assert.equal(stopConcentrationQuestion(held), "Stop concentrating on Bless?");
});

test("a concentration cast asks first while a hand-picked concentration is held, and the question has no name", () => {
  const character = makeChar({ concentration: startConcentration() });
  assert.deepEqual(replacedConcentration(character, concentrationSpell), {});
  assert.equal(stopConcentrationQuestion({}), "Stop concentrating?");
});

test("re-casting the spell that is held asks too", () => {
  const held = startConcentration({ name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 });
  const character = makeChar({ concentration: held });
  const again = { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", ...concentrationSpell };
  assert.deepEqual(replacedConcentration(character, again), held);
});

test("a concentration cast does not ask when nothing is held", () => {
  assert.equal(replacedConcentration(makeChar({ concentration: null }), concentrationSpell), null);
  assert.equal(replacedConcentration(makeChar(), concentrationSpell), null);
});

test("a spell that is not a concentration spell never asks, even while concentrating", () => {
  const character = makeChar({ concentration: startConcentration({ name: "Bless" }) });
  assert.equal(replacedConcentration(character, plainSpell), null);
  assert.equal(replacedConcentration(character, { details: undefined }), null);
});
