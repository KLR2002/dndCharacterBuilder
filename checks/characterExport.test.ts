import { test } from "node:test";
import assert from "node:assert/strict";
import type { Character, Folder } from "../src/types/character.ts";
import {
  CHARACTER_EXPORT_FORMAT,
  buildCharacterExport,
  parseCharacterExport,
  planImport,
  summarizeImport,
} from "../src/rules/characterExport.ts";
import { folderParentId } from "../src/rules/folderTree.ts";
import { makeChar } from "./testUtils.ts";

const folder = (id: string, name: string, parentId: string | null = null): Folder => ({
  id, name, createdAt: 1, parentId,
});

const stamped = (id: string, name: string, updatedAt: number, parentId: string | null = null, extra: Partial<Folder> = {}): Folder => ({
  id, name, createdAt: 1, updatedAt, parentId, ...extra,
});

const hero = (id: string, updatedAt: number, extra: Partial<Character> = {}): Character =>
  makeChar({ id, name: `Name of ${id}`, updatedAt, ...extra });

const names = (characters: Character[]) => characters.map(c => `${c.id}:${c.name}`).sort();
const folderIds = (folders: Folder[]) => folders.map(f => f.id).sort();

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

test("a concentration, named or hand-picked, survives a round trip and the format stays 1", () => {
  const concentrating = [
    makeChar({ id: "bless", name: "Bless Keeper", conditions: ["Blinded"], concentration: { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 } }),
    makeChar({ id: "hand", name: "Hand Keeper", conditions: [], concentration: {} }),
  ];
  const file = buildCharacterExport(concentrating, [], NOW) as unknown as { format: number };
  assert.equal(file.format, 1);
  const result = parseCharacterExport(JSON.stringify(file));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.characters.map(c => c.concentration), [
    { name: "Bless", source: "PHB", ownerKey: "Cleric__PHB", level: 1 },
    {},
  ]);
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
    text: JSON.stringify({ format: 1, characters: [{ name: "No Id", createdAt: 1 }], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder without a string id",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ name: "Camp", createdAt: 1 }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder without a name",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ id: "camp", createdAt: 1 }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder without a creation date",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ id: "camp", name: "Camp" }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a folder whose creation date is not a number",
    text: JSON.stringify({ format: 1, characters: [], folders: [{ id: "camp", name: "Camp", createdAt: "1" }] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a character without a name",
    text: JSON.stringify({ format: 1, characters: [{ id: "aster", createdAt: 1 }], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a character without a creation date",
    text: JSON.stringify({ format: 1, characters: [{ id: "aster", name: "Aster Vale" }], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a repeated character id",
    text: JSON.stringify({
      format: 1,
      characters: [{ id: "aster", name: "A", createdAt: 1 }, { id: "aster", name: "B", createdAt: 1 }],
      folders: [],
    }),
    reason: "Not a Character Export file",
  },
  {
    name: "a repeated folder id",
    text: JSON.stringify({
      format: 1,
      characters: [],
      folders: [{ id: "camp", name: "A", createdAt: 1 }, { id: "camp", name: "B", createdAt: 1 }],
    }),
    reason: "Not a Character Export file",
  },
  {
    name: "a format number of 0",
    text: JSON.stringify({ format: 0, characters: [], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a format number of -1",
    text: JSON.stringify({ format: -1, characters: [], folders: [] }),
    reason: "Not a Character Export file",
  },
  {
    name: "a format number that is not a whole number",
    text: JSON.stringify({ format: 1.5, characters: [], folders: [] }),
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
    characters: [{ id: "shared", name: "Shared", createdAt: 1 }],
    folders: [{ id: "shared", name: "Shared", createdAt: 1 }],
  });
  assert.equal(parseCharacterExport(text).ok, true);
});

const deviceState = () => ({
  characters: [
    hero("a", 5, { folderId: "camp", avatarUri: "file:///local-a.png" }),
    hero("device-only", 5),
  ],
  folders: [folder("camp", "Camp"), folder("old", "Old")],
});

const fileState = () => ({
  characters: [
    hero("a", 2, { name: "File a", folderId: "north", avatarUri: "file:///from-file-a.png" }),
    hero("b", 3, { folderId: null, avatarUri: "file:///from-file-b.png" }),
    hero("c", 4, { folderId: "gone" }),
  ],
  folders: [
    stamped("north", "North Road", 1, "camp", { collapsed: true }),
    stamped("camp", "Camp", 1, null, { collapsed: true }),
  ],
});

const byId = (characters: Character[]) => Object.fromEntries(characters.map(c => [c.id, c]));

test("Replace leaves exactly the file's characters and folders, every folder expanded", () => {
  const result = planImport(deviceState(), fileState(), "replace");
  assert.deepEqual(Object.keys(byId(result.characters)).sort(), ["a", "b", "c"]);
  assert.deepEqual(folderIds(result.folders), ["camp", "north"]);
  assert.ok(result.folders.every(f => f.collapsed === false));
  assert.equal(byId(result.characters).a.name, "File a", "the file's copy of a shared id is the one kept");
  assert.equal(byId(result.characters).a.folderId, "north");
  assert.equal(result.folders.find(f => f.id === "north")?.parentId, "camp", "a folder keeps its stored parent");
});

test("Replace keeps this device's avatarUri for a shared id and sets none for a file-only id", () => {
  const result = byId(planImport(deviceState(), fileState(), "replace").characters);
  assert.equal(result.a.avatarUri, "file:///local-a.png");
  assert.equal(result.b.avatarUri, null);
  assert.equal(result.c.avatarUri, null);
});

test("Replace sends a character whose folder is not in the file to Uncategorized", () => {
  const result = byId(planImport(deviceState(), fileState(), "replace").characters);
  assert.equal(result.c.folderId, null);
});

test("summarizeImport reports the file's totals and what Replace removes from this device", () => {
  const summary = summarizeImport(deviceState(), fileState());
  assert.deepEqual(summary.file, { characters: 3, folders: 2 });
  assert.deepEqual(summary.replaceRemoves, { characters: 1, folders: 1 });
});

test("summarizeImport's Add counts are the counts of planImport in Add mode", () => {
  const summary = summarizeImport(deviceState(), fileState());
  assert.deepEqual(summary.add, planImport(deviceState(), fileState(), "add").counts);
});

const tally = (added: number, updated: number, unchanged: number, removed = 0) => ({
  new: added, updated, unchanged, removed,
});

test("Add: the later updatedAt wins, equal and older copies are unchanged, file-only added, device-only kept", () => {
  const current = {
    characters: [
      hero("older-here", 5, { name: "Local older", avatarUri: "file:///local.png" }),
      hero("same", 7, { name: "Local same" }),
      hero("newer-here", 9, { name: "Local newer" }),
      hero("device-only", 1),
    ],
    folders: [],
  };
  const incoming = {
    characters: [
      hero("older-here", 6, { name: "File newer", avatarUri: "file:///from-file.png" }),
      hero("same", 7, { name: "File same" }),
      hero("newer-here", 3, { name: "File older" }),
      hero("file-only", 2, { avatarUri: "file:///from-file-only.png" }),
    ],
    folders: [],
  };
  const result = planImport(current, incoming, "add");
  const out = byId(result.characters);
  assert.equal(out["older-here"].name, "File newer");
  assert.equal(out["older-here"].avatarUri, "file:///local.png", "the device keeps its own portrait link");
  assert.equal(out.same.name, "Local same");
  assert.equal(out["newer-here"].name, "Local newer");
  assert.equal(out["device-only"].name, "Name of device-only");
  assert.equal(out["file-only"].name, "Name of file-only");
  assert.equal(out["file-only"].avatarUri, null, "a new character has no portrait link");
  assert.equal(result.characters.length, 5);
  assert.deepEqual(result.counts.characters, tally(1, 1, 2));
});

test("Add: a folder with the same id takes the incoming name and parent when its folderUpdatedAt is later, and keeps this device's collapsed", () => {
  const current = {
    characters: [],
    folders: [stamped("camp", "Camp", 5, null, { collapsed: true }), stamped("north", "North", 1, "camp", { collapsed: false })],
  };
  const incoming = {
    characters: [],
    folders: [stamped("camp", "Campfire", 9, null, { collapsed: false }), stamped("north", "North", 9, null, { collapsed: true })],
  };
  const result = planImport(current, incoming, "add");
  const out = Object.fromEntries(result.folders.map(f => [f.id, f]));
  assert.equal(out.camp.name, "Campfire");
  assert.equal(out.camp.collapsed, true, "collapsed stays local");
  assert.equal(out.north.parentId, null, "the later copy's parent wins");
  assert.equal(out.north.collapsed, false, "collapsed stays local even when the file's copy is collapsed");
  assert.deepEqual(result.counts.folders, tally(0, 2, 0));
});

test("Add: a later copy whose parent would close a cycle keeps this device's parent and takes the rest", () => {
  const current = {
    characters: [],
    folders: [stamped("x", "X", 1), stamped("y", "Y", 1, "x")],
  };
  const incoming = {
    characters: [],
    folders: [stamped("y", "Y", 0, null), stamped("x", "X from file", 3, "y")],
  };
  const result = planImport(current, incoming, "add");
  const out = Object.fromEntries(result.folders.map(f => [f.id, f]));
  assert.equal(out.x.parentId, null, "X keeps this device's parent, since X inside Y would close a cycle");
  assert.equal(out.x.name, "X from file", "the incoming name is still taken");
  assert.equal(out.x.updatedAt, 3, "the incoming updatedAt is still taken");
  assert.equal(out.y.parentId, "x");
});

test("Add: an older folder copy in the file is unchanged", () => {
  const current = { characters: [], folders: [stamped("camp", "Camp", 5)] };
  const incoming = { characters: [], folders: [stamped("camp", "Campfire", 2)] };
  const result = planImport(current, incoming, "add");
  assert.equal(result.folders[0].name, "Camp");
  assert.deepEqual(result.counts.folders, tally(0, 0, 1));
});

test("Add: a folder without updatedAt is compared by its createdAt", () => {
  const current = { characters: [], folders: [{ id: "camp", name: "Camp", createdAt: 8 }] };
  const equal = planImport(current, { characters: [], folders: [stamped("camp", "Campfire", 8)] }, "add");
  assert.equal(equal.folders[0].name, "Camp");
  assert.deepEqual(equal.counts.folders, tally(0, 0, 1));
  const later = planImport(current, { characters: [], folders: [stamped("camp", "Campfire", 9)] }, "add");
  assert.equal(later.folders[0].name, "Campfire");
  assert.deepEqual(later.counts.folders, tally(0, 1, 0));
});

test("Add: a different id with the same name (ignoring case) under the same parent merges into the existing folder", () => {
  const current = {
    characters: [hero("walker", 1, { folderId: "camp" })],
    folders: [stamped("camp", "Camp", 1)],
  };
  const incoming = {
    characters: [
      hero("scout", 1, { folderId: "north-b" }),
      hero("walker-copy", 1, { folderId: "camp-b" }),
    ],
    folders: [
      { id: "camp-b", name: "CAMP", createdAt: 0, parentId: null },
      stamped("north-b", "North Road", 1, "camp-b", { collapsed: true }),
    ],
  };
  const result = planImport(current, incoming, "add");
  assert.deepEqual(folderIds(result.folders), ["camp", "north-b"]);
  assert.equal(result.folders.find(f => f.id === "camp")?.name, "Camp", "the existing folder keeps its name");
  assert.equal(result.folders.find(f => f.id === "north-b")?.parentId, "camp", "the subfolder moves into the surviving folder");
  assert.equal(result.folders.find(f => f.id === "north-b")?.collapsed, false);
  assert.ok(result.folders.every(f => !/\(\d\)$/.test(f.name)), "no Name (2) folder appears");
  const out = byId(result.characters);
  assert.equal(out["walker-copy"].folderId, "camp");
  assert.equal(out.scout.folderId, "north-b");
  assert.deepEqual(result.counts.folders, tally(1, 0, 1));
});

test("Add: a folder with the same name under a different parent is a new folder, not a merge", () => {
  const current = { characters: [], folders: [folder("camp", "Camp"), folder("north", "North", "camp")] };
  const incoming = { characters: [], folders: [folder("other", "North")] };
  const result = planImport(current, incoming, "add");
  assert.deepEqual(folderIds(result.folders), ["camp", "north", "other"]);
  assert.equal(result.folders.find(f => f.id === "other")?.parentId, null);
  assert.deepEqual(result.counts.folders, tally(1, 0, 0));
});

test("Add: a subfolder listed before its parent still lands under the surviving parent", () => {
  const current = { characters: [], folders: [folder("camp", "Camp")] };
  const incoming = {
    characters: [],
    folders: [
      stamped("north-b", "North Road", 1, "camp-b"),
      stamped("camp-b", "Camp", 1),
    ],
  };
  const result = planImport(current, incoming, "add");
  assert.equal(result.folders.find(f => f.id === "north-b")?.parentId, "camp");
  assert.deepEqual(folderIds(result.folders), ["camp", "north-b"]);
});

test("Add: a winning rename that makes two siblings share a name merges them, keeping the earlier createdAt", () => {
  const current = {
    characters: [hero("in-trail", 1, { folderId: "ridge" })],
    folders: [
      stamped("camp", "Camp", 1),
      { id: "trail", name: "Trail", createdAt: 5, updatedAt: 5, parentId: null },
      { id: "ridge", name: "Ridge", createdAt: 6, updatedAt: 6, parentId: "trail" },
    ],
  };
  const incoming = {
    characters: [hero("walker", 1, { folderId: "trail" })],
    folders: [{ id: "trail", name: "Camp", createdAt: 5, updatedAt: 9, parentId: null }],
  };
  const result = planImport(current, incoming, "add");
  assert.deepEqual(folderIds(result.folders), ["camp", "ridge"]);
  assert.equal(result.folders.find(f => f.id === "ridge")?.parentId, "camp");
  const out = byId(result.characters);
  assert.equal(out.walker.folderId, "camp", "the merged-away folder's characters move to the survivor");
  assert.equal(out["in-trail"].folderId, "ridge", "a subfolder's characters stay in it");
  assert.deepEqual(result.counts.folders, tally(0, 0, 1), "a renamed folder that ends merged counts as unchanged");
});

test("Add: on a tie of createdAt the device's own folder survives a same-name merge", () => {
  const current = { characters: [], folders: [{ id: "trail", name: "Trail", createdAt: 5, updatedAt: 5, parentId: null }] };
  const incoming = {
    characters: [hero("walker", 1, { folderId: "fresh" })],
    folders: [
      { id: "fresh", name: "Camp", createdAt: 5, parentId: null },
      { id: "trail", name: "Camp", createdAt: 5, updatedAt: 9, parentId: null },
    ],
  };
  const result = planImport(current, incoming, "add");
  assert.deepEqual(folderIds(result.folders), ["trail"]);
  assert.equal(byId(result.characters).walker.folderId, "trail");
});

test("Add: a character whose folder is not in the file goes to Uncategorized", () => {
  const result = planImport({ characters: [], folders: [] }, { characters: [hero("c", 1, { folderId: "ghost" })], folders: [] }, "add");
  assert.equal(byId(result.characters).c.folderId, null);
});

test("Add: a new folder whose parent is not in the file reads as top-level", () => {
  const result = planImport({ characters: [], folders: [] }, { characters: [], folders: [stamped("orphan", "Orphan", 1, "nowhere")] }, "add");
  assert.equal(folderParentId(result.folders, "orphan"), null);
});

test("Add: a new folder and a new character from the file get collapsed false and avatarUri null", () => {
  const result = planImport(
    { characters: [], folders: [] },
    {
      characters: [hero("walker", 1, { avatarUri: "file:///from-file.png" })],
      folders: [stamped("camp", "Camp", 1, null, { collapsed: true })],
    },
    "add",
  );
  assert.equal(result.folders[0].collapsed, false);
  assert.equal(result.characters[0].avatarUri, null);
  assert.deepEqual(result.counts, { characters: tally(1, 0, 0), folders: tally(1, 0, 0) });
});

test("Add never deletes: device folders and characters survive a file that holds none of them", () => {
  const result = planImport(deviceState(), { characters: [], folders: [] }, "add");
  assert.deepEqual(names(result.characters), ["a:Name of a", "device-only:Name of device-only"]);
  assert.deepEqual(folderIds(result.folders), ["camp", "old"]);
});
