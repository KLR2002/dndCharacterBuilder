import test from "node:test";
import assert from "node:assert/strict";
import { tableColumnWidths } from "../src/rules/tableColumns.ts";

// Column 1: the header "Aa" and the cell "xxxxxxxxxx yy" (words of 10 and 2 characters, 13 in all).
//   minimum 10 * 8 + 16 = 96, natural 13 * 8 + 16 = 120.
// Column 2: the header "Bb" and the cell "one two three four" (longest word 5, whole text 18).
//   minimum 5 * 8 + 16 = 56, natural 18 * 8 + 16 = 160.
const headers = ["Aa", "Bb"];
const rows = [["xxxxxxxxxx yy", "one two three four"]];

test("when the natural widths fit, every column takes its natural width", () => {
  assert.deepEqual(tableColumnWidths(headers, rows, 280), [120, 160]);
});

test("without a measured width the natural widths are returned", () => {
  assert.deepEqual(tableColumnWidths(headers, rows, undefined), [120, 160]);
});

test("when the natural widths do not fit, the spare width is shared in proportion to natural minus minimum", () => {
  // Minimums 96 + 56 = 152; spare 48 split 24 : 104 gives 9 and 39.
  const widths = tableColumnWidths(headers, rows, 200);
  assert.deepEqual(widths, [105, 95]);
  assert.ok(widths.reduce((sum, w) => sum + w, 0) <= 200);
});

test("when even the minimums do not fit, each column takes its minimum and the table scrolls", () => {
  assert.deepEqual(tableColumnWidths(headers, rows, 130), [96, 56]);
});

test("a column never narrows below its longest single word", () => {
  const [first, second] = tableColumnWidths(headers, rows, 170);
  assert.ok(first >= 96, `first column ${first} is narrower than its word "xxxxxxxxxx"`);
  assert.ok(second >= 56, `second column ${second} is narrower than its word "three"`);
});

test("a natural width is capped, but a single word longer than the cap keeps its full width", () => {
  const longWord = "w".repeat(40);
  assert.deepEqual(tableColumnWidths(["H"], [[longWord]], 1000), [40 * 8 + 16]);
  const longPhrase = Array.from({ length: 30 }, () => "word").join(" ");
  assert.deepEqual(tableColumnWidths(["H"], [[longPhrase]], undefined), [180]);
});

test("a long-text column above the cap takes the spare width of a card, but never past its uncapped width", () => {
  // "d10" column stays at its 40 px. The text column is capped at 180 px but its uncapped width is 1928 px.
  const text = Array.from({ length: 40 }, () => "alpha").join(" ");
  assert.deepEqual(tableColumnWidths(["d10", "Behavior"], [["1-5", text]], 700), [40, 660]);
  assert.deepEqual(tableColumnWidths(["Aa", "Bb"], [["ab", "word ".repeat(29) + "word"]], 2000), [32, 1208]);
});

test("the font scale multiplies the character width and the cap but not the padding", () => {
  assert.deepEqual(tableColumnWidths(["Aa"], [["xxxxxxxxxx"]], 1000, 1), [96]);
  assert.deepEqual(tableColumnWidths(["Aa"], [["xxxxxxxxxx"]], 1000, 1.5), [136]);
  const longPhrase = Array.from({ length: 30 }, () => "word").join(" ");
  assert.deepEqual(tableColumnWidths(["H"], [[longPhrase]], undefined, 1.5), [270]);
});
