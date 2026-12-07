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
  assert.deepEqual(tableColumnWidths(["H"], [[longPhrase]], 1000), [180]);
});
