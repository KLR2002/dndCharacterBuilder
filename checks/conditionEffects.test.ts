import test from "node:test";
import assert from "node:assert/strict";
import type { AbilityKey, Character } from "../src/types/character.ts";
import { makeChar } from "./testUtils.ts";
import { maxHp } from "../src/rules/hp.ts";
import {
  automaticFailure,
  conditionMode,
  exhaustionLevel,
  exhaustionPatch,
  incapacitatingCondition,
  setExhaustionLevel,
  type RollKind,
} from "../src/rules/conditionEffects.ts";

const attack: RollKind = { kind: "attack" };
const check: RollKind = { kind: "check" };
const save = (ability: AbilityKey): RollKind => ({ kind: "save", ability });
const ABILITIES: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

// The Condition Mode table, written from the spec: a cell lists the conditions that give it.

test("attack disadvantage comes from Blinded, Frightened, Poisoned, Prone and Restrained", () => {
  for (const name of ["Blinded", "Frightened", "Poisoned", "Prone", "Restrained"]) {
    assert.deepEqual(conditionMode([name], attack), { mode: "disadvantage", causes: [name] }, name);
  }
});

test("attack disadvantage comes from Exhaustion 3 and not from Exhaustion 2", () => {
  assert.deepEqual(conditionMode(["Exhaustion 3"], attack), { mode: "disadvantage", causes: ["Exhaustion 3"] });
  assert.deepEqual(conditionMode(["Exhaustion 2"], attack), { mode: "none", causes: [] });
});

test("ability check disadvantage comes from Frightened, Poisoned and Exhaustion 1", () => {
  for (const name of ["Frightened", "Poisoned"]) {
    assert.deepEqual(conditionMode([name], check), { mode: "disadvantage", causes: [name] }, name);
  }
  assert.deepEqual(conditionMode(["Exhaustion 1"], check), { mode: "disadvantage", causes: ["Exhaustion 1"] });
});

test("a Dexterity save has disadvantage from Restrained, and from Exhaustion 3", () => {
  assert.deepEqual(conditionMode(["Restrained"], save("dex")), { mode: "disadvantage", causes: ["Restrained"] });
  assert.deepEqual(conditionMode(["Exhaustion 3"], save("dex")), { mode: "disadvantage", causes: ["Exhaustion 3"] });
});

test("any other save has disadvantage only from Exhaustion 3", () => {
  assert.deepEqual(conditionMode(["Exhaustion 3"], save("con")), { mode: "disadvantage", causes: ["Exhaustion 3"] });
  assert.deepEqual(conditionMode(["Exhaustion 3"], save("wis")), { mode: "disadvantage", causes: ["Exhaustion 3"] });
});

test("Restrained gives no disadvantage on a Strength or Wisdom save", () => {
  assert.deepEqual(conditionMode(["Restrained"], save("str")), { mode: "none", causes: [] });
  assert.deepEqual(conditionMode(["Restrained"], save("wis")), { mode: "none", causes: [] });
});

test("advantage comes from Invisible on an attack", () => {
  assert.deepEqual(conditionMode(["Invisible"], attack), { mode: "advantage", causes: ["Invisible"] });
});

test("Charmed, Deafened, Grappled, Incapacitated and Surprised give no Condition Mode on any roll", () => {
  const rolls: RollKind[] = [attack, check, save("dex"), save("con")];
  for (const name of ["Charmed", "Deafened", "Grappled", "Incapacitated", "Surprised"]) {
    for (const roll of rolls) {
      assert.deepEqual(conditionMode([name], roll), { mode: "none", causes: [] }, `${name} ${roll.kind}`);
    }
  }
});

test("Restrained and Poisoned give an attack disadvantage, a Strength check disadvantage, a Dexterity save disadvantage and a Wisdom save none", () => {
  const conditions = ["Restrained", "Poisoned"];
  assert.deepEqual(conditionMode(conditions, attack), { mode: "disadvantage", causes: ["Poisoned", "Restrained"] });
  assert.deepEqual(conditionMode(conditions, check), { mode: "disadvantage", causes: ["Poisoned"] });
  assert.deepEqual(conditionMode(conditions, save("dex")), { mode: "disadvantage", causes: ["Restrained"] });
  assert.deepEqual(conditionMode(conditions, save("wis")), { mode: "none", causes: [] });
});

test("Invisible and Poisoned give an attack a plain Roll with no causes", () => {
  assert.deepEqual(conditionMode(["Invisible", "Poisoned"], attack), { mode: "none", causes: [] });
});

test("advantage and disadvantage cancel even when the disadvantage comes from Exhaustion", () => {
  assert.deepEqual(conditionMode(["Invisible", "Exhaustion 3"], attack), { mode: "none", causes: [] });
});

test("plain Exhaustion and Exhaustion 1 give disadvantage on ability checks only, caused by Exhaustion 1", () => {
  for (const conditions of [["Exhaustion 1"], ["Exhaustion"]]) {
    assert.deepEqual(conditionMode(conditions, check), { mode: "disadvantage", causes: ["Exhaustion 1"] });
    assert.deepEqual(conditionMode(conditions, attack), { mode: "none", causes: [] });
    assert.deepEqual(conditionMode(conditions, save("con")), { mode: "none", causes: [] });
  }
});

test("Exhaustion 3 gives disadvantage on checks, attacks and a Constitution save, caused by Exhaustion 3", () => {
  const conditions = ["Exhaustion 3"];
  assert.deepEqual(conditionMode(conditions, check), { mode: "disadvantage", causes: ["Exhaustion 3"] });
  assert.deepEqual(conditionMode(conditions, attack), { mode: "disadvantage", causes: ["Exhaustion 3"] });
  assert.deepEqual(conditionMode(conditions, save("con")), { mode: "disadvantage", causes: ["Exhaustion 3"] });
});

test("condition names match case-insensitively", () => {
  assert.deepEqual(conditionMode(["POISONED"], check), { mode: "disadvantage", causes: ["Poisoned"] });
  assert.deepEqual(conditionMode(["exhaustion 3"], save("con")), { mode: "disadvantage", causes: ["Exhaustion 3"] });
});

test("Paralyzed, Petrified, Stunned and Unconscious make Strength and Dexterity saves an Automatic Failure naming the condition", () => {
  for (const name of ["Paralyzed", "Petrified", "Stunned", "Unconscious"]) {
    for (const ability of ABILITIES) {
      const expected = ability === "str" || ability === "dex" ? name : null;
      assert.equal(automaticFailure([name], ability), expected, `${name} ${ability}`);
    }
  }
});

test("Incapacitated alone is not an Automatic Failure", () => {
  for (const ability of ABILITIES) {
    assert.equal(automaticFailure(["Incapacitated"], ability), null, ability);
  }
});

// Exhaustion Level

test("exhaustionLevel reads the saved form, and plain Exhaustion is level 1", () => {
  assert.equal(exhaustionLevel([]), 0);
  assert.equal(exhaustionLevel(["Poisoned"]), 0);
  assert.equal(exhaustionLevel(["Exhaustion"]), 1);
  assert.equal(exhaustionLevel(["Exhaustion 4"]), 4);
  assert.equal(exhaustionLevel(["exhaustion 2"]), 2);
});

test("setExhaustionLevel adds, replaces and removes the Exhaustion entry and keeps other conditions", () => {
  assert.deepEqual(setExhaustionLevel([], 1), ["Exhaustion 1"]);
  assert.deepEqual(setExhaustionLevel(["Poisoned"], 3), ["Poisoned", "Exhaustion 3"]);
  assert.deepEqual(setExhaustionLevel(["Exhaustion"], 2), ["Exhaustion 2"]);
  assert.deepEqual(setExhaustionLevel(["Poisoned", "Exhaustion 1"], 0), ["Poisoned"]);
});

test("setExhaustionLevel caps at 6 and treats a level below 1 as none", () => {
  assert.deepEqual(setExhaustionLevel([], 7), ["Exhaustion 6"]);
  assert.deepEqual(setExhaustionLevel(["Exhaustion 2"], -1), []);
});

// The Exhaustion stepper's patch. Current HP is 1 in these, well below any maximum, so only the conditions move.

const patchOf = (conditions: string[], level: number) =>
  exhaustionPatch(makeChar({ conditions, currentHp: 1 }), level, maxHp);

test("stepping up from no Exhaustion gives Exhaustion 1, then Exhaustion 2", () => {
  const once = patchOf([], 1);
  assert.deepEqual(once, { conditions: ["Exhaustion 1"] });
  assert.deepEqual(patchOf(once.conditions ?? [], 2), { conditions: ["Exhaustion 2"] });
});

test("stepping down three times from Exhaustion 2 removes Exhaustion on the last step", () => {
  let conditions: string[] = ["Exhaustion 2"];
  conditions = patchOf(conditions, 1).conditions ?? [];
  assert.deepEqual(conditions, ["Exhaustion 1"]);
  conditions = patchOf(conditions, 0).conditions ?? [];
  assert.deepEqual(conditions, []);
  conditions = patchOf(conditions, -1).conditions ?? [];
  assert.deepEqual(conditions, []);
});

test("the stepper stops at Exhaustion 6", () => {
  assert.deepEqual(patchOf(["Exhaustion 6"], 7), { conditions: ["Exhaustion 6"] });
});

test("a saved plain Exhaustion steps up to Exhaustion 2", () => {
  assert.deepEqual(patchOf(["Exhaustion"], 2), { conditions: ["Exhaustion 2"] });
});

test("the stepper keeps other conditions in their order", () => {
  assert.deepEqual(patchOf(["Poisoned", "Exhaustion 1", "Prone"], 3), {
    conditions: ["Poisoned", "Exhaustion 3", "Prone"],
  });
  assert.deepEqual(patchOf(["Poisoned", "Exhaustion 1", "Prone"], 0), {
    conditions: ["Poisoned", "Prone"],
  });
});

// Exhaustion halves the hit point maximum, and the stepper moves current HP with it

const fighter31 = (extra: Partial<Character> = {}) =>
  makeChar({
    classes: [{ className: "Fighter", source: "PHB", level: 3 }],
    baseAbilityScores: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
    rolledHitPoints: { Fighter__2: 9 },
    ...extra,
  });

test("Exhaustion 4 on a maximum of 31 drops current HP to 15 and writes no temp HP", () => {
  const c = fighter31({ currentHp: 28, tempHp: 5 });
  assert.equal(maxHp(c), 31);
  const patch = exhaustionPatch(c, 4, maxHp);
  assert.deepEqual(patch, { conditions: ["Exhaustion 4"], currentHp: 15 });
  assert.equal("tempHp" in patch, false);
});

test("going back to Exhaustion 3 restores the maximum and leaves current HP out of the patch", () => {
  const c = fighter31({ currentHp: 15, tempHp: 5, conditions: ["Exhaustion 4"] });
  assert.equal(maxHp(c), 15);
  assert.deepEqual(exhaustionPatch(c, 3, maxHp), { conditions: ["Exhaustion 3"] });
  assert.equal(maxHp({ ...c, conditions: ["Exhaustion 3"] }), 31);
});

test("current HP at or below the halved maximum is not changed", () => {
  assert.deepEqual(exhaustionPatch(fighter31({ currentHp: 15 }), 4, maxHp), { conditions: ["Exhaustion 4"] });
  assert.deepEqual(exhaustionPatch(fighter31({ currentHp: 9 }), 4, maxHp), { conditions: ["Exhaustion 4"] });
});

test("a manual maximum override of 31 is halved too", () => {
  const c = makeChar({ maxHpOverride: 31, currentHp: 28 });
  assert.deepEqual(exhaustionPatch(c, 4, maxHp), { conditions: ["Exhaustion 4"], currentHp: 15 });
});

// Incapacitating conditions

test("incapacitatingCondition names the first incapacitating condition in list order, or null", () => {
  assert.equal(incapacitatingCondition([]), null);
  assert.equal(incapacitatingCondition(["Poisoned", "Charmed"]), null);
  assert.equal(incapacitatingCondition(["Poisoned", "stunned"]), "Stunned");
  assert.equal(incapacitatingCondition(["Incapacitated"]), "Incapacitated");
});

// Every condition against every roll class, with the Condition Mode written out from the 2014 table in the spec.
// Columns: attack, ability check, Dexterity save, Strength save, Constitution save.
type Expected = { mode: "none" | "advantage" | "disadvantage"; causes: string[] };
const NONE: Expected = { mode: "none", causes: [] };
const DIS = (...causes: string[]): Expected => ({ mode: "disadvantage", causes });
const ADV = (...causes: string[]): Expected => ({ mode: "advantage", causes });
const EVERY_ROLL: [string, Expected[]][] = [
  ["Blinded", [DIS("Blinded"), NONE, NONE, NONE, NONE]],
  ["Charmed", [NONE, NONE, NONE, NONE, NONE]],
  ["Deafened", [NONE, NONE, NONE, NONE, NONE]],
  ["Frightened", [DIS("Frightened"), DIS("Frightened"), NONE, NONE, NONE]],
  ["Grappled", [NONE, NONE, NONE, NONE, NONE]],
  ["Incapacitated", [NONE, NONE, NONE, NONE, NONE]],
  ["Invisible", [ADV("Invisible"), NONE, NONE, NONE, NONE]],
  ["Paralyzed", [NONE, NONE, NONE, NONE, NONE]],
  ["Petrified", [NONE, NONE, NONE, NONE, NONE]],
  ["Poisoned", [DIS("Poisoned"), DIS("Poisoned"), NONE, NONE, NONE]],
  ["Prone", [DIS("Prone"), NONE, NONE, NONE, NONE]],
  ["Restrained", [DIS("Restrained"), NONE, DIS("Restrained"), NONE, NONE]],
  ["Stunned", [NONE, NONE, NONE, NONE, NONE]],
  ["Unconscious", [NONE, NONE, NONE, NONE, NONE]],
  ["Exhaustion 1", [NONE, DIS("Exhaustion 1"), NONE, NONE, NONE]],
  [
    "Exhaustion 3",
    [
      DIS("Exhaustion 3"),
      DIS("Exhaustion 3"),
      DIS("Exhaustion 3"),
      DIS("Exhaustion 3"),
      DIS("Exhaustion 3"),
    ],
  ],
];
const EVERY_ROLL_KINDS: RollKind[] = [attack, check, save("dex"), save("str"), save("con")];
const EVERY_ROLL_NAMES = ["attack", "ability check", "Dexterity save", "Strength save", "Constitution save"];

test("every condition gives every roll class the Condition Mode the 2014 table names", () => {
  for (const [condition, expectedByRoll] of EVERY_ROLL) {
    EVERY_ROLL_KINDS.forEach((roll, index) => {
      assert.deepEqual(
        conditionMode([condition], roll),
        expectedByRoll[index],
        `${condition} on a ${EVERY_ROLL_NAMES[index]}`,
      );
    });
  }
});
