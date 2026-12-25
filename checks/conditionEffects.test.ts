import test from "node:test";
import assert from "node:assert/strict";
import type { AbilityKey } from "../src/types/character.ts";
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

// The Exhaustion stepper's patch

test("stepping up from no Exhaustion gives Exhaustion 1, then Exhaustion 2", () => {
  const once = exhaustionPatch({ conditions: [] }, 1);
  assert.deepEqual(once, { conditions: ["Exhaustion 1"] });
  assert.deepEqual(exhaustionPatch({ conditions: once.conditions }, 2), { conditions: ["Exhaustion 2"] });
});

test("stepping down three times from Exhaustion 2 removes Exhaustion on the last step", () => {
  let conditions: string[] = ["Exhaustion 2"];
  conditions = exhaustionPatch({ conditions }, 1).conditions ?? [];
  assert.deepEqual(conditions, ["Exhaustion 1"]);
  conditions = exhaustionPatch({ conditions }, 0).conditions ?? [];
  assert.deepEqual(conditions, []);
  conditions = exhaustionPatch({ conditions }, -1).conditions ?? [];
  assert.deepEqual(conditions, []);
});

test("the stepper stops at Exhaustion 6", () => {
  assert.deepEqual(exhaustionPatch({ conditions: ["Exhaustion 6"] }, 7), { conditions: ["Exhaustion 6"] });
});

test("a saved plain Exhaustion steps up to Exhaustion 2", () => {
  assert.deepEqual(exhaustionPatch({ conditions: ["Exhaustion"] }, 2), { conditions: ["Exhaustion 2"] });
});

test("the stepper keeps other conditions in their order", () => {
  assert.deepEqual(exhaustionPatch({ conditions: ["Poisoned", "Exhaustion 1", "Prone"] }, 3), {
    conditions: ["Poisoned", "Exhaustion 3", "Prone"],
  });
  assert.deepEqual(exhaustionPatch({ conditions: ["Poisoned", "Exhaustion 1", "Prone"] }, 0), {
    conditions: ["Poisoned", "Prone"],
  });
});

// Incapacitating conditions

test("incapacitatingCondition names the first incapacitating condition in list order, or null", () => {
  assert.equal(incapacitatingCondition([]), null);
  assert.equal(incapacitatingCondition(["Poisoned", "Charmed"]), null);
  assert.equal(incapacitatingCondition(["Poisoned", "stunned"]), "Stunned");
  assert.equal(incapacitatingCondition(["Incapacitated"]), "Incapacitated");
});
