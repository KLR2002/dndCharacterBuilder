import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canExport,
  exportNotice,
  importCountLines,
  importNotices,
  undoNotice,
} from "../src/rules/characterExportStatus.ts";
import type { ImportSummary } from "../src/rules/characterExport.ts";

const summary: ImportSummary = {
  file: { characters: 3, folders: 1 },
  replaceRemoves: { characters: 2, folders: 0 },
  add: {
    characters: { new: 1, updated: 1, unchanged: 1, removed: 0 },
    folders: { new: 0, updated: 0, unchanged: 1, removed: 0 },
  },
};

test("export is enabled only when there is a character or a folder", () => {
  assert.equal(canExport(0, 0), false);
  assert.equal(canExport(1, 0), true);
  assert.equal(canExport(0, 1), true);
});

test("a saved export says so; a cancelled save says nothing; a failed save shows its reason", () => {
  assert.deepEqual(exportNotice({ ok: true }), { tone: "info", text: "Exported." });
  assert.equal(exportNotice({ ok: false, cancelled: true, reason: "Cancelled" }), null);
  assert.deepEqual(exportNotice({ ok: false, reason: "No space left" }), { tone: "error", text: "No space left" });
});

test("a successful import says so, then names the books the device lacks", () => {
  assert.deepEqual(importNotices({ ok: true, missingBooks: [] }), [{ tone: "info", text: "Imported." }]);
  assert.deepEqual(importNotices({ ok: true, missingBooks: ["PHB", "XGE"] }), [
    { tone: "info", text: "Imported." },
    { tone: "info", text: "These books are not on this device: PHB, XGE." },
  ]);
});

test("a failed import shows only its reason", () => {
  assert.deepEqual(importNotices({ ok: false, reason: "Not a Character Export file" }), [
    { tone: "error", text: "Not a Character Export file" },
  ]);
});

test("the dialog counts use singular nouns for one and plural otherwise", () => {
  assert.deepEqual(importCountLines(summary), {
    file: "This file has 3 characters and 1 folder.",
    replace: "Replace removes 2 characters and 0 folders on this device.",
    addCharacters: "Add: 1 new, 1 updated, 1 unchanged characters",
    addFolders: "Add: 0 new, 0 updated, 1 unchanged folders",
  });
  const one: ImportSummary = { ...summary, file: { characters: 1, folders: 0 }, replaceRemoves: { characters: 1, folders: 1 } };
  assert.equal(importCountLines(one).file, "This file has 1 character and 0 folders.");
  assert.equal(importCountLines(one).replace, "Replace removes 1 character and 1 folder on this device.");
});

test("undo reports whether it restored the import", () => {
  assert.deepEqual(undoNotice(true), { tone: "info", text: "Import undone." });
  assert.deepEqual(undoNotice(false), { tone: "error", text: "No import to undo." });
});
