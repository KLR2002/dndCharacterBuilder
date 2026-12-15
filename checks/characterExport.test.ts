import { test } from "node:test";
import assert from "node:assert/strict";
import type { Character, Folder } from "../src/types/character.ts";
import {
  CHARACTER_EXPORT_FORMAT,
  buildCharacterExport,
  parseCharacterExport,
} from "../src/rules/characterExport.ts";
import { makeChar } from "./testUtils.ts";

const folder = (id: string, name: string, parentId: string | null = null): Folder => ({
  id, name, createdAt: 1, parentId,
});

const NOW = Date.UTC(2026, 11, 15, 10, 0, 0);

const sampleCharacters = (): Character[] => [
  makeChar({ id: "aster", name: "Aster Vale", folderId: "camp", avatarUri: "file:///portraits/aster.png" }),
  makeChar({ id: "brin", name: "Brin Tallow", folderId: null, avatarUri: null, creationProgress: { currentStep: "race" } }),
];

const sampleFolders = (): Folder[] => [
  folder("camp", "Camp"),
  folder("north", "North Road", "camp"),
];

test("the built export holds the format number, the export date, every character and folder", () => {
  const file = buildCharacterExport(sampleCharacters(), sampleFolders(), NOW) as unknown as Record<string, unknown>;
  assert.equal(file.format, CHARACTER_EXPORT_FORMAT);
  assert.equal(CHARACTER_EXPORT_FORMAT, 1);
  assert.equal(file.exportedAt, new Date(NOW).toISOString());
  assert.deepEqual((file.characters as Character[]).map(c => c.id), ["aster", "brin"]);
  assert.deepEqual((file.folders as Folder[]).map(f => f.id), ["camp", "north"]);
});

test("the built export clears every avatarUri and carries no settings, books or catalog", () => {
  const file = buildCharacterExport(sampleCharacters(), sampleFolders(), NOW) as unknown as Record<string, unknown>;
  for (const c of file.characters as Character[]) {
    assert.equal(c.avatarUri, null, `avatarUri of ${c.id}`);
  }
  assert.deepEqual(Object.keys(file).sort(), ["characters", "exportedAt", "folders", "format"]);
  assert.equal(sampleCharacters()[0].avatarUri, "file:///portraits/aster.png", "the source characters are not mutated");
});

test("the built export keeps drafts", () => {
  const file = buildCharacterExport(sampleCharacters(), [], NOW) as unknown as { characters: Character[] };
  assert.deepEqual(file.characters[1].creationProgress, { currentStep: "race" });
});

test("a valid file round-trips through build and parse with portraits null", () => {
  const text = JSON.stringify(buildCharacterExport(sampleCharacters(), sampleFolders(), NOW));
  const result = parseCharacterExport(text);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.characters, sampleCharacters().map(c => ({ ...c, avatarUri: null })));
  assert.deepEqual(result.folders, sampleFolders());
});

const refusals: { name: string; text: string; reason: string }[] = [
  { name: "text that is not JSON", text: "{ not json", reason: "Not a Character Export file" },
  { name: "JSON that is not an object", text: "[]", reason: "Not a Character Export file" },
  { name: "a missing format number", text: JSON.stringify({ characters: [], folders: [] }), reason: "Not a Character Export file" },
  { name: "a non-integer format number", text: JSON.stringify({ format: "1", characters: [], folders: [] }), reason: "Not a Character Export file" },
  { name: "a missing characters array", text: JSON.stringify({ format: 1, folders: [] }), reason: "Not a Character Export file" },
  { name: "a missing folders array", text: JSON.stringify({ format: 1, characters: [] }), reason: "Not a Character Export file" },
  {
    name: "a character without a string id",
    text: JSON.stringify({ format: 1, characters: [{ name: "No Id" }], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder without a string id",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ name: "Camp" }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder without a name",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ id: "camp" }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a repeated character id",
    text: JSON.stringify({ format: 1, characters: [{ id: "aster" }, { id: "aster" }], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a repeated folder id",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ id: "camp", name: "A" }, { id: "camp", name: "B" }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a format number higher than this app knows",
    text: JSON.stringify({ format: CHARACTER_EXPORT_FORMAT + 1, characters: [], folders: [] }),
    reason: "Update the app to import this file",
  },
];

for (const c of refusals) {
  test(`a file with ${c.name} is refused with a reason`, () => {
    const result = parseCharacterExport(c.text);
    assert.deepEqual(result, { ok: false, reason: c.reason });
  });
}

test("a file with the same id on a character and a folder is accepted, since the lists are separate", () => {
  const text = JSON.stringify({
    format: 1,
    characters: [{ id: "shared" }],
    folders: [{ id: "shared", name: "Shared" }],
  });
  assert.equal(parseCharacterExport(text).ok, true);
});
