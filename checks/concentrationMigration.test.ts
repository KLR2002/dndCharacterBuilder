import test from "node:test";
import assert from "node:assert/strict";
import { ALL_BOOKS } from "../src/constants/books.ts";
import { migrateCharacter } from "../src/rules/migrateCharacter.ts";
import { makeChar } from "./testUtils.ts";

const load = (raw: object) => migrateCharacter(JSON.parse(JSON.stringify(raw)), undefined, undefined, ALL_BOOKS);

test("an older save with Concentration in its conditions loads with a hand-picked concentration, listed once", () => {
  const migrated = load(makeChar({ conditions: ["Blinded", "Concentration"] }));
  assert.deepEqual(migrated.conditions, ["Blinded"]);
  assert.deepEqual(migrated.concentration, {});
});

test("the legacy name is moved in any case and every copy is removed", () => {
  const migrated = load(makeChar({ conditions: ["CONCENTRATION", "concentration"] }));
  assert.deepEqual(migrated.conditions, []);
  assert.deepEqual(migrated.concentration, {});
});

test("a save that already holds a concentration keeps its spell", () => {
  const bless = { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 };
  const migrated = load(makeChar({ conditions: ["Concentration"], concentration: bless }));
  assert.deepEqual(migrated.conditions, []);
  assert.deepEqual(migrated.concentration, bless);
});

test("a save without the legacy condition is left as it was", () => {
  const migrated = load(makeChar({ conditions: ["Blinded"] }));
  assert.deepEqual(migrated.conditions, ["Blinded"]);
  assert.equal(migrated.concentration, undefined);
});

test("migrating a migrated save changes nothing", () => {
  const once = load(makeChar({ conditions: ["Concentration"] }));
  const twice = migrateCharacter(JSON.parse(JSON.stringify(once)), undefined, undefined, ALL_BOOKS);
  assert.deepEqual(twice.conditions, once.conditions);
  assert.deepEqual(twice.concentration, once.concentration);
});
