import { test } from "node:test";
import assert from "node:assert/strict";
import {
  castRollAlternatives,
  castSpellRolls,
  describeCastRolls,
  planCastRolls,
  type CastRollOwner,
  type CastRollSpell,
} from "../src/rules/spellCast.ts";
import type { RollAndPublish } from "../src/rules/actionRolls.ts";
import type { RollLogEntryInput } from "../src/rules/rollLog.ts";
import type { RandomSource } from "../src/rules/dice.ts";

/** A random source with fixed faces, cycling: each die lands on the next queued face. */
function fixedFaces(faces: number[]): RandomSource {
  let index = 0;
  return (sides) => Math.min(sides, Math.max(1, faces[index++ % faces.length]));
}

/** The roll seam: runs `make` once and records every input it publishes, counting the seam runs. */
function recordingSeam(entries: RollLogEntryInput[], counter: { runs: number }, random: RandomSource = fixedFaces([1])): RollAndPublish {
  return (make) => {
    counter.runs += 1;
    const made = make(random);
    entries.push(...(Array.isArray(made) ? made : [made]));
    return made;
  };
}

const owner: CastRollOwner = { characterLevel: 5, abilityModifier: 3, attackBonus: 6 };

const emberLance: CastRollSpell = {
  level: 2,
  description: "A lance of fire.",
  rolls: [{ kind: "damage", dice: "3d6", type: "fire", perSlot: { dice: "1d6", every: 1 } }],
};

function poolsAt(spell: CastRollSpell, castLevel: number, o: CastRollOwner = owner): string[] {
  return planCastRolls(spell, castLevel, o).pools.map((p) => p.pool);
}

test("upcast adds the per-slot dice once for each slot level above the spell's level", () => {
  const cases: [number, string][] = [
    [2, "3d6"],
    [3, "4d6"],
    [4, "5d6"],
  ];
  for (const [castLevel, pool] of cases) assert.deepEqual(poolsAt(emberLance, castLevel), [pool], `cast at level ${castLevel}`);
});

test("an every-other-level upcast adds its dice only at each full step", () => {
  const frost: CastRollSpell = {
    level: 1,
    description: "",
    rolls: [{ kind: "damage", dice: "2d6", type: "cold", perSlot: { dice: "1d8", every: 2 } }],
  };
  const cases: [number, string][] = [
    [1, "2d6"],
    [2, "2d6"],
    [3, "2d6 + 1d8"],
    [4, "2d6 + 1d8"],
    [5, "2d6 + 2d8"],
    [6, "2d6 + 2d8"],
  ];
  for (const [castLevel, pool] of cases) assert.deepEqual(poolsAt(frost, castLevel), [pool], `cast at level ${castLevel}`);
});

test("a cantrip takes the dice of the highest scaling level at or below the character's level", () => {
  const sparkle: CastRollSpell = {
    level: 0,
    description: "",
    rolls: [{ kind: "damage", dice: "1d8", type: "radiant", cantrip: { 1: "1d8", 5: "2d8", 11: "3d8" } }],
  };
  const cases: [number, string][] = [
    [1, "1d8"],
    [4, "1d8"],
    [5, "2d8"],
    [10, "2d8"],
    [11, "3d8"],
  ];
  for (const [characterLevel, pool] of cases) {
    assert.deepEqual(poolsAt(sparkle, 0, { ...owner, characterLevel }), [pool], `character level ${characterLevel}`);
  }
});

test("a cantrip below every scaling level makes no roll for that set of dice", () => {
  const sparkle: CastRollSpell = {
    level: 0,
    description: "",
    rolls: [{ kind: "damage", dice: "1d8", type: "radiant", cantrip: { 5: "2d8" } }],
  };
  assert.deepEqual(planCastRolls(sparkle, 0, { ...owner, characterLevel: 3 }).pools, []);
});

test("a spell that adds the spellcasting modifier adds it once to the pool, positive or negative", () => {
  const healing = (addModifier: boolean): CastRollSpell => ({
    level: 1,
    description: "",
    rolls: [{ kind: "healing", dice: "1d8", addModifier }],
  });
  assert.deepEqual(poolsAt(healing(true), 1), ["1d8 + 3"]);
  assert.deepEqual(poolsAt(healing(false), 1), ["1d8"]);
  assert.deepEqual(poolsAt(healing(true), 1, { ...owner, abilityModifier: -1 }), ["1d8 - 1"]);
});

test("a pool that already carries a flat bonus keeps it and adds the modifier to it", () => {
  const dart: CastRollSpell = {
    level: 1,
    description: "",
    rolls: [{ kind: "damage", dice: "1d4 + 1", type: "force", addModifier: true }],
  };
  assert.deepEqual(poolsAt(dart, 1), ["1d4 + 4"]);
});

test("each set of dice is its own pool, in the order the spell gives them, with its damage type", () => {
  const twoKinds: CastRollSpell = {
    level: 3,
    description: "",
    rolls: [
      { kind: "damage", dice: "2d6", type: "fire" },
      { kind: "damage", dice: "1d4", type: "cold" },
    ],
  };
  assert.deepEqual(planCastRolls(twoKinds, 3, owner).pools, [
    { kind: "damage", pool: "2d6", type: "fire" },
    { kind: "damage", pool: "1d4", type: "cold" },
  ]);
});

test("an attack spell rolls a d20 at the owner's attack bonus, and a save spell rolls none", () => {
  const attack: CastRollSpell = { level: 0, spellAttack: ["R"], rolls: [{ kind: "damage", dice: "1d10", type: "force" }] };
  assert.deepEqual(planCastRolls(attack, 0, owner).attack, { modifier: 6 });

  const save: CastRollSpell = {
    level: 0,
    description: "Each creature makes a Dexterity saving throw.",
    rolls: [{ kind: "damage", dice: "1d8", type: "radiant" }],
  };
  assert.equal(planCastRolls(save, 0, owner).attack, null);
});

test("a spell with no Rolls rolls only its attack, and nothing when it has no attack", () => {
  const bare: CastRollSpell = { level: 1, spellAttack: ["R"], description: "" };
  assert.deepEqual(planCastRolls(bare, 1, owner), { attack: { modifier: 6 }, pools: [] });

  const plain: CastRollSpell = { level: 1, description: "" };
  assert.deepEqual(planCastRolls(plain, 1, owner), { attack: null, pools: [] });
});

test("the roll preview names the attack and each set of dice at the chosen level", () => {
  assert.equal(describeCastRolls({ ...emberLance, spellAttack: ["R"] }, 4, owner), "+6 to hit · 5d6 fire");
  assert.equal(describeCastRolls({ level: 1, description: "", rolls: [{ kind: "healing", dice: "1d4", addModifier: true }] }, 1, owner), "1d4 + 3 healing");
  assert.equal(describeCastRolls({ level: 1, description: "" }, 1, owner), "");
});

test("a cast publishes its pools as one batch, with the save in the source when no sheet opened", () => {
  const entries: RollLogEntryInput[] = [];
  const counter = { runs: 0 };
  castSpellRolls(
    { level: 3, description: "", rolls: [{ kind: "damage", dice: "2d6", type: "fire" }, { kind: "damage", dice: "1d4", type: "cold" }] },
    3,
    owner,
    { name: "Ember Burst", save: { ability: "DEX", dc: 13 } },
    recordingSeam(entries, counter),
    fixedFaces([2]),
  );
  assert.equal(counter.runs, 1);
  assert.deepEqual(
    entries.map((e) => e.source),
    ["Ember Burst · fire damage · DC 13 DEX save", "Ember Burst · cold damage · DC 13 DEX save"],
  );
  assert.deepEqual(
    entries.map((e) => e.roll.dice.length),
    [2, 1],
  );
});

test("an attack publishes the d20 with a damage follow-up, and a natural 20 doubles the dice", () => {
  const entries: RollLogEntryInput[] = [];
  const counter = { runs: 0 };
  const bolt: CastRollSpell = { level: 0, spellAttack: ["R"], description: "", rolls: [{ kind: "damage", dice: "1d10 + 3", type: "force" }] };
  castSpellRolls(bolt, 0, owner, { name: "Ember Bolt", mode: "advantage" }, recordingSeam(entries, counter, fixedFaces([20])), fixedFaces([20]));

  assert.equal(entries.length, 1);
  const attack = entries[0];
  assert.equal(attack.source, "Ember Bolt attack");
  assert.equal(attack.d20Mode, "advantage");
  assert.equal(attack.followUp?.label, "Roll critical damage");

  attack.followUp?.onPress();
  assert.equal(counter.runs, 2);
  const damage = entries[1];
  assert.equal(damage.source, "Ember Bolt · force damage");
  assert.equal(damage.critical, true);
  assert.equal(damage.roll.dice.length, 2);
  assert.equal(damage.roll.modifier, 3);
});

test("a natural 20 doubles only the first damage pool, and the later damage pools roll normally", () => {
  const entries: RollLogEntryInput[] = [];
  const counter = { runs: 0 };
  const arrow: CastRollSpell = {
    level: 2,
    spellAttack: ["R"],
    description: "",
    rolls: [
      { kind: "damage", dice: "4d4", type: "acid" },
      { kind: "damage", dice: "2d4", type: "acid" },
    ],
  };
  castSpellRolls(arrow, 2, owner, { name: "Ember Arrow" }, recordingSeam(entries, counter, fixedFaces([20])), fixedFaces([20]));
  entries[0].followUp?.onPress();

  assert.deepEqual(
    entries.slice(1).map((e) => [e.source, e.critical, e.roll.dice.length]),
    [
      ["Ember Arrow · acid damage", true, 8],
      ["Ember Arrow · acid damage", false, 2],
    ],
  );
});

test("a non-critical attack offers Roll damage, and a flat healing or temporary HP roll is published at once", () => {
  const entries: RollLogEntryInput[] = [];
  const counter = { runs: 0 };
  const attack: CastRollSpell = { level: 1, spellAttack: ["R"], description: "", rolls: [{ kind: "damage", dice: "1d6", type: "fire" }] };
  castSpellRolls(attack, 1, owner, { name: "Ember Dart" }, recordingSeam(entries, counter, fixedFaces([9])), fixedFaces([9]));
  assert.equal(entries[0].followUp?.label, "Roll damage");
  assert.equal(entries.length, 1, "the damage waits for the follow-up");

  const warded: CastRollSpell = {
    level: 1,
    description: "",
    rolls: [
      { kind: "healing", dice: "1d4", addModifier: true },
      { kind: "tempHp", dice: "1d6" },
    ],
  };
  const healed: RollLogEntryInput[] = [];
  castSpellRolls(warded, 1, owner, { name: "Ember Ward" }, recordingSeam(healed, { runs: 0 }), fixedFaces([4]));
  assert.deepEqual(
    healed.map((e) => e.source),
    ["Ember Ward · healing", "Ember Ward · temporary HP"],
  );
  assert.equal(healed[0].followUp, undefined);
});

test("an attack spell with no Rolls publishes only its d20, with no follow-up", () => {
  const entries: RollLogEntryInput[] = [];
  const bare: CastRollSpell = { level: 1, spellAttack: ["R"], description: "" };
  castSpellRolls(bare, 1, owner, { name: "Ember Mark" }, recordingSeam(entries, { runs: 0 }), fixedFaces([12]));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].source, "Ember Mark attack");
  assert.equal(entries[0].followUp, undefined);
});

test("a spell that rolls nothing publishes nothing", () => {
  const entries: RollLogEntryInput[] = [];
  const counter = { runs: 0 };
  castSpellRolls({ level: 1, description: "" }, 1, owner, { name: "Ember Hush" }, recordingSeam(entries, counter) as RollAndPublish, fixedFaces([1]));
  assert.equal(counter.runs, 0);
  assert.deepEqual(entries, []);
});

test("Agonizing Blast adds the modifier to a beam that does not carry it in its data", () => {
  const beam: CastRollSpell = { level: 0, spellAttack: ["R"], description: "", rolls: [{ kind: "damage", dice: "1d10", type: "force" }] };
  assert.deepEqual(poolsAt(beam, 0), ["1d10"]);
  assert.deepEqual(poolsAt(beam, 0, { ...owner, agonizingBlast: true }), ["1d10 + 3"]);
});

// Invented names and labels. Two Rolls share a `choice`, so a cast rolls one of them.
const sampleToll: CastRollSpell = {
  level: 0,
  description: "",
  rolls: [
    { kind: "damage", dice: "1d8", type: "necrotic", cantrip: { 1: "1d8", 5: "2d8", 11: "3d8", 17: "4d8" }, choice: "Unhurt target" },
    { kind: "damage", dice: "1d12", type: "necrotic", cantrip: { 1: "1d12", 5: "2d12", 11: "3d12", 17: "4d12" }, choice: "Hurt target" },
  ],
};

test("a cast with alternatives rolls only the chosen one, and the first when none is named", () => {
  assert.deepEqual(poolsAt(sampleToll, 0, { ...owner, characterLevel: 1 }), ["1d8"]);
  assert.deepEqual(planCastRolls(sampleToll, 0, { ...owner, characterLevel: 1 }, 1).pools.map((p) => p.pool), ["1d12"]);
});

test("the chosen alternative's cantrip dice follow the character level: tiers at 1, 5, 11 and 17", () => {
  const cases: [number, string, string][] = [
    [1, "1d8", "1d12"],
    [5, "2d8", "2d12"],
    [11, "3d8", "3d12"],
    [17, "4d8", "4d12"],
  ];
  for (const [characterLevel, unhurt, hurt] of cases) {
    const o = { ...owner, characterLevel };
    assert.deepEqual(poolsAt(sampleToll, 0, o), [unhurt], `unhurt at ${characterLevel}`);
    assert.deepEqual(planCastRolls(sampleToll, 0, o, 1).pools.map((p) => p.pool), [hurt], `hurt at ${characterLevel}`);
  }
});

test("a chosen alternative's roll names its label in the source of the roll", () => {
  const entries: RollLogEntryInput[] = [];
  castSpellRolls(sampleToll, 0, { ...owner, characterLevel: 1 }, { name: "Sample Toll", alternative: 1 }, recordingSeam(entries, { runs: 0 }), fixedFaces([3]));
  assert.deepEqual(
    entries.map((e) => e.source),
    ["Sample Toll · necrotic damage · Hurt target"],
  );
  assert.equal(entries[0].roll.dice.length, 1);
});

test("castRollAlternatives lists each alternative's label and dice at the character's level", () => {
  assert.deepEqual(castRollAlternatives(sampleToll, 0, { ...owner, characterLevel: 11 }), [
    { index: 0, label: "Unhurt target", text: "3d8 necrotic" },
    { index: 1, label: "Hurt target", text: "3d12 necrotic" },
  ]);
});

test("the roll preview lists the alternatives joined with 'or', sharing the type word", () => {
  assert.equal(describeCastRolls(sampleToll, 0, { ...owner, characterLevel: 1 }), "1d8 or 1d12 necrotic");
  assert.equal(describeCastRolls(sampleToll, 0, { ...owner, characterLevel: 5 }), "2d8 or 2d12 necrotic");
});
