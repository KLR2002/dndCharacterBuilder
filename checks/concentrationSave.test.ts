import { test } from "node:test";
import assert from "node:assert/strict";
import type { Character } from "../src/types/character.ts";
import { hitPointPatch, type HitPointAction, type HitPointTarget } from "../src/rules/hitPointPool.ts";
import { isConcentrating, startConcentration } from "../src/rules/concentration.ts";
import {
  concentrationSaveMode,
  concentrationSaveRequest,
  concentrationSaveRollEntry,
  keepConcentrationPatch,
  resolveConcentrationSave,
  rollConcentrationSave,
} from "../src/rules/concentrationSave.ts";
import type { RandomSource, Roll } from "../src/rules/dice.ts";
import type { RollAndPublish } from "../src/rules/actionRolls.ts";
import type { RollLogEntryInput } from "../src/rules/rollLog.ts";
import { makeChar } from "./testUtils.ts";

const MAX_HP = 60;

const concentrating = (overrides: Partial<Character> = {}) =>
  makeChar({ activeWildShape: null, concentration: startConcentration({ name: "Bless" }), currentHp: 50, tempHp: 0, ...overrides });

/** The request for one HP action, computed the way the app does: the patch first, then the request. */
function requestFor(character: Character, action: HitPointAction, target?: HitPointTarget) {
  const patch = hitPointPatch(character, action, MAX_HP, target);
  return concentrationSaveRequest(character, action, patch);
}

/** A random source that lands on the given faces in order, cycling. */
function fixedFaces(faces: number[]): RandomSource {
  let index = 0;
  return (sides) => Math.min(sides, Math.max(1, faces[index++ % faces.length]));
}

/** The roll seam: runs `make` with `random` and records what it publishes. */
function recordingSeam(entries: RollLogEntryInput[], random: RandomSource): RollAndPublish {
  return (make) => {
    const made = make(random);
    entries.push(...(Array.isArray(made) ? made : [made]));
    return made;
  };
}

test("damage of 2 or more asks for a save with DC max(10, floor(damage / 2))", () => {
  const cases: [number, number][] = [
    [2, 10],
    [21, 10],
    [22, 11],
    [40, 20],
  ];
  for (const [amount, dc] of cases) {
    assert.deepEqual(requestFor(concentrating(), { kind: "damage", amount }), { dc }, `damage ${amount}`);
  }
});

test("the request counts the whole hit, including damage that temp HP absorbs", () => {
  const character = concentrating({ currentHp: 20, tempHp: 10 });
  assert.deepEqual(requestFor(character, { kind: "damage", amount: 26 }), { dc: 13 });
});

test("a Wild Shape's request counts the beast's damage plus the leftover on the character", () => {
  const shape = { name: "Black Bear", source: "SRD", ac: 11, currentHp: 10, maxHp: 19 };
  const character = concentrating({ activeWildShape: shape, currentHp: 30 });
  assert.deepEqual(requestFor(character, { kind: "damage", amount: 24 }, "wildShape"), { dc: 12 });
});

test("a Wild Shape's damage that stays within the beast asks for the minimum DC", () => {
  const shape = { name: "Black Bear", source: "SRD", ac: 11, currentHp: 10, maxHp: 19 };
  const character = concentrating({ activeWildShape: shape, currentHp: 30 });
  assert.deepEqual(requestFor(character, { kind: "damage", amount: 4 }, "wildShape"), { dc: 10 });
});

test("no request when the hit leaves the character at 0 HP", () => {
  const character = concentrating({ currentHp: 5 });
  assert.equal(requestFor(character, { kind: "damage", amount: 9 }), null);
  assert.equal(requestFor(character, { kind: "damage", amount: 5 }), null);
});

test("no request for a Wild Shape's carry-over that takes the character to 0 HP", () => {
  const shape = { name: "Black Bear", source: "SRD", ac: 11, currentHp: 10, maxHp: 19 };
  const character = concentrating({ activeWildShape: shape, currentHp: 12 });
  assert.equal(requestFor(character, { kind: "damage", amount: 30 }, "wildShape"), null);
});

test("no request for damage of 1, healing, temp HP or setting HP", () => {
  const cases: [string, HitPointAction][] = [
    ["damage 1", { kind: "damage", amount: 1 }],
    ["heal", { kind: "heal", amount: 10 }],
    ["temp HP", { kind: "temp", amount: 8 }],
    ["set HP above 0", { kind: "set", amount: 30 }],
  ];
  for (const [label, action] of cases) {
    assert.equal(requestFor(concentrating(), action), null, label);
  }
});

test("no request for a character that is not concentrating", () => {
  const character = makeChar({ activeWildShape: null, concentration: null, currentHp: 50 });
  assert.equal(requestFor(character, { kind: "damage", amount: 12 }), null);
});

test("no request when a Wild Shape target has no form to take the damage", () => {
  assert.equal(requestFor(concentrating(), { kind: "damage", amount: 12 }, "wildShape"), null);
});

const held = startConcentration({ name: "Bless" });

test("the save rolls the Constitution bonus through the roll seam, in the chosen mode", () => {
  const entries: RollLogEntryInput[] = [];
  const roll = rollConcentrationSave(
    { constitutionBonus: 3, mode: "advantage", dc: 10, held, characterName: "Nell", onKeep: () => {} },
    recordingSeam(entries, fixedFaces([5, 15])),
  );
  assert.equal(roll.total, 18);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].d20Mode, "advantage");
  assert.equal(entries[0].characterName, "Nell");
  assert.equal(entries[0].roll.total, 18);
});

test("a passed save's card reads the DC and offers no follow-up", () => {
  const entry = concentrationSaveRollEntry({ roll: { total: 13 } as Roll, dc: 13, mode: "none", held, onKeep: () => {} });
  assert.equal(entry.source, "Concentration Save · DC 13");
  assert.equal(entry.followUp, undefined);
});

test("a failed save's card says concentration ends and offers Keep", () => {
  const entry = concentrationSaveRollEntry({ roll: { total: 12 } as Roll, dc: 13, mode: "none", held, onKeep: () => {} });
  assert.equal(entry.source, "Concentration Save · DC 13 · Concentration ends");
  assert.equal(entry.followUp?.label, "Keep concentration");
  assert.equal(entry.followUp?.rolls, false);
});

test("Keep on a failed save's card calls back with the patch that restores the held spell", () => {
  const patches: Partial<Character>[] = [];
  const entry = concentrationSaveRollEntry({
    roll: { total: 12 } as Roll,
    dc: 13,
    mode: "none",
    held,
    onKeep: (patch) => patches.push(patch),
  });
  entry.followUp?.onPress();
  assert.deepEqual(patches, [keepConcentrationPatch(held)]);
  assert.deepEqual(patches[0].concentration, { name: "Bless" });
});

test("a total at or above the DC keeps concentration with no patch", () => {
  assert.deepEqual(resolveConcentrationSave({ total: 13 }, 13), { kept: true, patch: {} });
  assert.deepEqual(resolveConcentrationSave({ total: 14 }, 13), { kept: true, patch: {} });
});

test("a total below the DC ends concentration, and Keep restores the held spell", () => {
  const lost = resolveConcentrationSave({ total: 12 }, 13);
  assert.equal(lost.kept, false);
  const after = { ...concentrating(), ...lost.patch };
  assert.equal(isConcentrating(after), false);
  const restored = { ...after, ...keepConcentrationPatch(held) };
  assert.equal(isConcentrating(restored), true);
  assert.deepEqual(restored.concentration, { name: "Bless" });
});

test("a Keep on a held spell with no name restores it without one", () => {
  assert.deepEqual(keepConcentrationPatch({}), { concentration: {} });
});

test("disadvantage keeps the lower die", () => {
  const entries: RollLogEntryInput[] = [];
  const roll = rollConcentrationSave(
    { constitutionBonus: 0, mode: "disadvantage", dc: 10, held, onKeep: () => {} },
    recordingSeam(entries, fixedFaces([4, 17])),
  );
  assert.equal(roll.total, 4);
  assert.equal(entries[0].d20Mode, "disadvantage");
});

test("a Constitution save at Exhaustion 3 rolls with disadvantage and names the cause on a failed save", () => {
  const choice = concentrationSaveMode(["Exhaustion 3"]);
  assert.deepEqual(choice, { mode: "disadvantage", causes: ["Exhaustion 3"] });
  const entries: RollLogEntryInput[] = [];
  const roll = rollConcentrationSave(
    { constitutionBonus: 0, mode: choice.mode, causes: choice.causes, dc: 10, held, onKeep: () => {} },
    recordingSeam(entries, fixedFaces([4, 17])),
  );
  assert.equal(roll.total, 4);
  assert.equal(entries[0].d20Mode, "disadvantage");
  assert.equal(entries[0].source, "Concentration Save · DC 10 · Exhaustion 3 · Concentration ends");
});

test("a Constitution save at Exhaustion 3 names the cause on a passed save", () => {
  const choice = concentrationSaveMode(["Exhaustion 3"]);
  const entries: RollLogEntryInput[] = [];
  rollConcentrationSave(
    { constitutionBonus: 0, mode: choice.mode, causes: choice.causes, dc: 10, held, onKeep: () => {} },
    recordingSeam(entries, fixedFaces([15, 12])),
  );
  assert.equal(entries[0].source, "Concentration Save · DC 10 · Exhaustion 3");
  assert.equal(entries[0].followUp, undefined);
});

test("a sheet's chosen mode rolls with no cause, even at Exhaustion 3", () => {
  assert.deepEqual(concentrationSaveMode(["Exhaustion 3"], "advantage"), { mode: "advantage", causes: [] });
  assert.deepEqual(concentrationSaveMode(["Exhaustion 3"], "none"), { mode: "none", causes: [] });
  const entries: RollLogEntryInput[] = [];
  rollConcentrationSave(
    { constitutionBonus: 0, mode: "advantage", dc: 10, held, onKeep: () => {} },
    recordingSeam(entries, fixedFaces([15, 12])),
  );
  assert.equal(entries[0].source, "Concentration Save · DC 10");
});

test("a save with no Condition Mode rolls plain, with no cause", () => {
  assert.deepEqual(concentrationSaveMode([]), { mode: "none", causes: [] });
  assert.deepEqual(concentrationSaveMode(["Prone"]), { mode: "none", causes: [] });
});
