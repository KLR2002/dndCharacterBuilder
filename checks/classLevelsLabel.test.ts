import { test } from "node:test";
import assert from "node:assert/strict";
import { classLevelsLabel } from "../src/rules/leveling.ts";
import type { CharacterClass } from "../src/types/character.ts";

const cl = (className: string, level: number): CharacterClass => ({
  className,
  source: "PHB",
  level,
});

test("classLevelsLabel names a single class with its level", () => {
  assert.equal(classLevelsLabel([cl("Fighter", 5)]), "Fighter 5");
});

test("classLevelsLabel joins several classes in stored order", () => {
  assert.equal(
    classLevelsLabel([cl("Fighter", 5), cl("Wizard", 3)]),
    "Fighter 5 / Wizard 3",
  );
  assert.equal(
    classLevelsLabel([cl("Wizard", 3), cl("Fighter", 5)]),
    "Wizard 3 / Fighter 5",
  );
});

test("classLevelsLabel returns an empty string when there are no classes", () => {
  assert.equal(classLevelsLabel([]), "");
});
