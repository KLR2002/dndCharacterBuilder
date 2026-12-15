import { test } from "node:test";
import assert from "node:assert/strict";
import { characterExportFileName } from "../src/services/characterExportFileName.ts";

test("export file name uses the local date, zero-padded", () => {
  assert.equal(characterExportFileName(new Date(2026, 0, 5, 12, 0, 0)), "characters-2026-01-05.json");
  assert.equal(characterExportFileName(new Date(2026, 8, 9, 12, 0, 0)), "characters-2026-09-09.json");
  assert.equal(characterExportFileName(new Date(2026, 11, 15, 12, 0, 0)), "characters-2026-12-15.json");
});

test("export file name near midnight uses the local day, not UTC", () => {
  assert.equal(characterExportFileName(new Date(2026, 11, 31, 23, 59, 59)), "characters-2026-12-31.json");
  assert.equal(characterExportFileName(new Date(2027, 0, 1, 0, 0, 1)), "characters-2027-01-01.json");
  assert.equal(characterExportFileName(new Date(2026, 2, 1, 0, 0, 0)), "characters-2026-03-01.json");
});
