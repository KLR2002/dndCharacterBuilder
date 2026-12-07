import test from "node:test";
import assert from "node:assert/strict";
import {
  ALIGNMENT_GRID,
  alignmentAfterTap,
  selectedAlignment,
} from "../src/rules/alignment.ts";

test("the grid lists rows Good, Neutral, Evil and columns Lawful, Neutral, Chaotic", () => {
  assert.deepEqual(
    ALIGNMENT_GRID.map((row) => row.map((cell) => cell.code)),
    [
      ["LG", "NG", "CG"],
      ["LN", "N", "CN"],
      ["LE", "NE", "CE"],
    ],
  );
  assert.deepEqual(
    ALIGNMENT_GRID.map((row) => row.map((cell) => cell.name)),
    [
      ["Lawful Good", "Neutral Good", "Chaotic Good"],
      ["Lawful Neutral", "True Neutral", "Chaotic Neutral"],
      ["Lawful Evil", "Neutral Evil", "Chaotic Evil"],
    ],
  );
});

test("tapping an unselected cell stores its full name", () => {
  assert.equal(alignmentAfterTap("", "Chaotic Good"), "Chaotic Good");
  assert.equal(alignmentAfterTap("Lawful Evil", "True Neutral"), "True Neutral");
});

test("tapping the selected cell clears the stored value", () => {
  assert.equal(alignmentAfterTap("True Neutral", "True Neutral"), "");
});

test("tapping a cell replaces stored text that is not one of the nine", () => {
  assert.equal(alignmentAfterTap("Unaligned", "Lawful Good"), "Lawful Good");
});

test("the selected cell is the one whose full name is stored", () => {
  assert.equal(selectedAlignment("Neutral Evil"), "Neutral Evil");
  assert.equal(selectedAlignment("True Neutral"), "True Neutral");
});

test("text outside the nine selects no cell", () => {
  assert.equal(selectedAlignment("Unaligned"), undefined);
  assert.equal(selectedAlignment("lawful good"), undefined);
  assert.equal(selectedAlignment(""), undefined);
  assert.equal(selectedAlignment(undefined), undefined);
});
