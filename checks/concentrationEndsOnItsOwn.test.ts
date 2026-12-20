import { test } from "node:test";
import assert from "node:assert/strict";
import type { Character } from "../src/types/character.ts";
import { hitPointPatch, type HitPointAction, type HitPointTarget } from "../src/rules/hitPointPool.ts";
import { conditionToggle, isConcentrating, startConcentration } from "../src/rules/concentration.ts";
import { applyLongRest, applyShortRest } from "../src/rules/rest.ts";
import { makeChar } from "./testUtils.ts";

const apply = (character: Character, patch: Partial<Character>): Character => ({ ...character, ...patch });
const concentrating = (overrides: Partial<Character> = {}) =>
  makeChar({ activeWildShape: null, concentration: startConcentration({ name: "Bless" }), ...overrides });

const bear = { name: "Black Bear", source: "SRD", ac: 11, currentHp: 4, maxHp: 19 };
const MAX_HP = 20;

function afterHp(character: Character, action: HitPointAction, target?: HitPointTarget): Character {
  return apply(character, hitPointPatch(character, action, MAX_HP, target));
}

test("an HP action that leaves current HP at 0 ends concentration", () => {
  const cases: [string, number, HitPointAction][] = [
    ["damage equal to HP", 0, { kind: "damage", amount: 5 }],
    ["damage past HP", 0, { kind: "damage", amount: 9 }],
    ["damage past temp HP and HP", 2, { kind: "damage", amount: 7 }],
    ["set HP to 0", 0, { kind: "set", amount: 0 }],
  ];
  for (const [label, tempHp, action] of cases) {
    const before = concentrating({ currentHp: 5, tempHp });
    assert.equal(isConcentrating(afterHp(before, action)), false, label);
  }
});

test("an HP action that leaves current HP above 0 keeps concentration", () => {
  const cases: [string, number, HitPointAction][] = [
    ["damage that stays above 0", 0, { kind: "damage", amount: 4 }],
    ["damage fully absorbed by temp HP", 2, { kind: "damage", amount: 2 }],
    ["heal", 0, { kind: "heal", amount: 3 }],
    ["set HP above 0", 0, { kind: "set", amount: 3 }],
    ["temp HP", 0, { kind: "temp", amount: 6 }],
  ];
  for (const [label, tempHp, action] of cases) {
    const before = concentrating({ currentHp: 5, tempHp });
    assert.equal(isConcentrating(afterHp(before, action)), true, label);
  }
});

test("damage or a drop to the Wild Shape with the character above 0 keeps concentration", () => {
  const shaped = concentrating({ currentHp: 20, tempHp: 0, activeWildShape: bear });
  assert.equal(isConcentrating(afterHp(shaped, { kind: "damage", amount: 4 })), true);
  assert.equal(isConcentrating(afterHp(shaped, { kind: "damage", amount: 3 }, "wildShape")), true);
  assert.equal(isConcentrating(afterHp(shaped, { kind: "set", amount: 0 }, "wildShape")), true);
});

test("damage to a Wild Shape that carries over to 0 character HP ends concentration", () => {
  const shaped = concentrating({ currentHp: 5, tempHp: 0, activeWildShape: bear });
  assert.equal(isConcentrating(afterHp(shaped, { kind: "damage", amount: 10 })), false);
});

test("damage to a Wild Shape that carries over but leaves the character above 0 keeps concentration", () => {
  const shaped = concentrating({ currentHp: 20, tempHp: 0, activeWildShape: bear });
  assert.equal(isConcentrating(afterHp(shaped, { kind: "damage", amount: 10 })), true);
});

test("adding an incapacitating condition ends concentration, in any case", () => {
  for (const name of ["Incapacitated", "Paralyzed", "Petrified", "Stunned", "Unconscious", "unconscious"]) {
    const held = concentrating({ conditions: [] });
    assert.equal(isConcentrating(apply(held, conditionToggle(held, name))), false, name);
  }
});

test("adding another condition keeps concentration", () => {
  const held = concentrating({ conditions: [] });
  assert.equal(isConcentrating(apply(held, conditionToggle(held, "Blinded"))), true);
});

test("removing an incapacitating condition leaves concentration as it is", () => {
  const ended = makeChar({ conditions: ["Unconscious"], concentration: null });
  const cleared = apply(ended, conditionToggle(ended, "Unconscious"));
  assert.deepEqual(cleared.conditions, []);
  assert.equal(isConcentrating(cleared), false);
  const held = concentrating({ conditions: ["Unconscious"] });
  const heldCleared = apply(held, conditionToggle(held, "Unconscious"));
  assert.equal(isConcentrating(heldCleared), true);
});

test("picking Concentration by hand while an incapacitating condition is held is allowed", () => {
  const unconscious = makeChar({ conditions: ["Unconscious"], concentration: null });
  assert.equal(isConcentrating(apply(unconscious, conditionToggle(unconscious, "Concentration"))), true);
});

test("a Long Rest ends concentration", () => {
  assert.equal(isConcentrating(applyLongRest(concentrating({ currentHp: 3 }))), false);
});

test("a Short Rest keeps concentration", () => {
  assert.equal(isConcentrating(applyShortRest(concentrating({ currentHp: 3 }), 2)), true);
});
