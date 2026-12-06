import { test } from "node:test";
import assert from "node:assert/strict";
import type { Folder } from "../src/types/character.ts";
import {
  childFolders,
  folderCharacterCount,
  folderIndentLevel,
  folderParentId,
  isSiblingNameTaken,
  effectiveFolderId,
} from "../src/rules/folderTree.ts";
import { makeChar } from "./testUtils.ts";

const folder = (id: string, name: string, parentId?: string | null): Folder => ({
  id, name, createdAt: 1, ...(parentId === undefined ? {} : { parentId }),
});

test("folders without parentId, or with a missing parent, read as top-level", () => {
  const folders = [
    folder("camp", "Camp"),
    folder("orphan", "Orphan", "gone"),
    folder("child", "Child", "camp"),
  ];
  assert.equal(folderParentId(folders, "camp"), null);
  assert.equal(folderParentId(folders, "orphan"), null);
  assert.equal(folderParentId(folders, "child"), "camp");
  assert.equal(folderParentId(folders, "unknown"), null);
  assert.deepEqual(childFolders(folders, null).map(f => f.id), ["camp", "orphan"]);
  assert.deepEqual(childFolders(folders, "camp").map(f => f.id), ["child"]);
});

test("a parent cycle in saved data reads as top-level and terminates", () => {
  const folders = [
    folder("a", "A", "b"),
    folder("b", "B", "a"),
    folder("c", "C", "a"),
  ];
  assert.equal(folderParentId(folders, "a"), null);
  assert.equal(folderParentId(folders, "b"), null);
  assert.equal(folderParentId(folders, "c"), "a");
  assert.equal(folderIndentLevel(folders, "c"), 1);
  assert.equal(folderCharacterCount(folders, [makeChar({ folderId: "c" })], "a"), 1);
});

test("a character whose folder no longer exists reads as Uncategorized", () => {
  const folders = [folder("camp", "Camp")];
  assert.equal(effectiveFolderId(folders, makeChar({ folderId: "camp" })), "camp");
  assert.equal(effectiveFolderId(folders, makeChar({ folderId: "deleted" })), null);
  assert.equal(effectiveFolderId(folders, makeChar({ folderId: null })), null);
});

test("sibling names are trimmed, case-insensitive and scoped to one parent", () => {
  const folders = [
    folder("camp", "Camp"),
    folder("trips", "Trips"),
    folder("day1", "Day 1", "trips"),
  ];
  assert.equal(isSiblingNameTaken(folders, null, "camp"), true);
  assert.equal(isSiblingNameTaken(folders, null, " Camp "), true);
  assert.equal(isSiblingNameTaken(folders, null, "Camp", "trips"), true);
  assert.equal(isSiblingNameTaken(folders, "trips", "Camp"), false);
  assert.equal(isSiblingNameTaken(folders, null, "Day 1"), false);
  assert.equal(isSiblingNameTaken(folders, "trips", "day 1"), true);
  assert.equal(isSiblingNameTaken(folders, null, "camp", "camp"), false);
});

test("counts include every character in the subtree and nothing outside it", () => {
  const folders = [
    folder("trips", "Trips"),
    folder("day1", "Day 1", "trips"),
    folder("night", "Night", "day1"),
    folder("camp", "Camp"),
  ];
  const characters = [
    makeChar({ id: "a", folderId: "trips" }),
    makeChar({ id: "b", folderId: "day1" }),
    makeChar({ id: "c", folderId: "day1" }),
    makeChar({ id: "d", folderId: "night" }),
    makeChar({ id: "e", folderId: "camp" }),
    makeChar({ id: "f", folderId: null }),
  ];
  assert.equal(folderCharacterCount(folders, characters, "trips"), 4);
  assert.equal(folderCharacterCount(folders, characters, "day1"), 3);
  assert.equal(folderCharacterCount(folders, characters, "night"), 1);
  assert.equal(folderCharacterCount(folders, characters, "camp"), 1);
});

test("indent level is the depth, capped at 3", () => {
  const folders = [
    folder("l1", "1"),
    folder("l2", "2", "l1"),
    folder("l3", "3", "l2"),
    folder("l4", "4", "l3"),
    folder("l5", "5", "l4"),
  ];
  assert.deepEqual(
    ["l1", "l2", "l3", "l4", "l5"].map(id => folderIndentLevel(folders, id)),
    [0, 1, 2, 3, 3],
  );
});
