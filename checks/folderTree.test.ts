import { test } from "node:test";
import assert from "node:assert/strict";
import type { Folder } from "../src/types/character.ts";
import {
  canMoveFolder,
  dropAllowed,
  childFolders,
  folderCharacterCount,
  folderIndentLevel,
  folderMoveProblem,
  folderParentId,
  isSiblingNameTaken,
  effectiveFolderId,
  moveCharactersOutOf,
  moveTargets,
  planFolderDelete,
  visibleFolders,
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

test("deleting a folder moves its subfolders into its parent, renaming a clash with a ' (2)' suffix", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("trips-day1", "Day 1", "trips"),
    folder("roads-day1", "Day 1", "roads"),
    folder("trips-night", "Night", "trips"),
  ];
  const plan = planFolderDelete(folders, "trips");
  assert.ok(plan);
  assert.equal(plan.parentId, "roads");
  assert.deepEqual(plan.folders, [
    folder("roads", "Roads"),
    folder("trips-day1", "Day 1 (2)", "roads"),
    folder("roads-day1", "Day 1", "roads"),
    folder("trips-night", "Night", "roads"),
  ]);
});

test("deleting a top-level folder moves its subfolders to the top level, and nothing else changes", () => {
  const folders = [
    folder("camp", "Camp"),
    folder("camp-night", "Night", "camp"),
    folder("camp-night-dusk", "Dusk", "camp-night"),
    folder("misc", "Misc"),
  ];
  const plan = planFolderDelete(folders, "camp");
  assert.ok(plan);
  assert.equal(plan.parentId, null);
  assert.deepEqual(plan.folders, [
    folder("camp-night", "Night", null),
    folder("camp-night-dusk", "Dusk", "camp-night"),
    folder("misc", "Misc"),
  ]);
});

test("moved subfolders that clash with the parent or with each other get distinct names", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("roads-day1", "Day 1", "roads"),
    folder("roads-day1-two", "Day 1 (2)", "roads"),
    folder("trips", "Trips", "roads"),
    folder("trips-a", "Day 1", "trips"),
    folder("trips-b", "day 1", "trips"),
  ];
  const plan = planFolderDelete(folders, "trips");
  assert.ok(plan);
  assert.deepEqual(
    plan.folders.filter(f => f.id.startsWith("trips-")).map(f => f.name),
    ["Day 1 (3)", "day 1 (4)"],
  );
  assert.equal(new Set(plan.folders.filter(f => f.parentId === "roads").map(f => f.name.toLowerCase())).size, 4);
});

test("a folder that does not exist plans nothing", () => {
  assert.equal(planFolderDelete([folder("camp", "Camp")], "missing"), null);
});

test("characters in the deleted folder move to its parent and no character is lost", () => {
  const characters = [
    makeChar({ id: "aria", folderId: "trips" }),
    makeChar({ id: "bo", folderId: "trips-day1" }),
    makeChar({ id: "cy", folderId: null }),
    makeChar({ id: "di", folderId: "gone" }),
  ];
  const moved = moveCharactersOutOf(characters, "trips", "roads");
  assert.deepEqual(moved.map(c => c.id), ["aria", "bo", "cy", "di"]);
  assert.deepEqual(moved.map(c => c.folderId), ["roads", "trips-day1", null, "gone"]);
  const top = moveCharactersOutOf(characters, "trips", null);
  assert.deepEqual(top.map(c => c.folderId), [null, "trips-day1", null, "gone"]);
});

test("a search shows only the folders above a matching character, expanded, and keeps saved collapsed states", () => {
  const folders: Folder[] = [
    { id: "trips", name: "Trips", createdAt: 1, collapsed: true },
    { id: "day1", name: "Day 1", createdAt: 1, parentId: "trips", collapsed: false },
    { id: "camp", name: "Camp", createdAt: 1, collapsed: false },
  ];
  const aria = makeChar({ id: "aria", folderId: "day1" });
  const shown = visibleFolders(folders, [aria], "aria");
  assert.deepEqual(
    shown,
    new Map([
      ["trips", { expanded: true }],
      ["day1", { expanded: true }],
    ]),
  );
  assert.equal(folders[0].collapsed, true);
});

test("an empty query shows every folder with its saved state", () => {
  const folders: Folder[] = [
    { id: "trips", name: "Trips", createdAt: 1, collapsed: true },
    { id: "camp", name: "Camp", createdAt: 1 },
  ];
  assert.deepEqual(
    visibleFolders(folders, [], ""),
    new Map([
      ["trips", { expanded: false }],
      ["camp", { expanded: true }],
    ]),
  );
});

test("a query that matches no character shows nothing", () => {
  const folders: Folder[] = [{ id: "camp", name: "Camp", createdAt: 1 }];
  assert.deepEqual(visibleFolders(folders, [], "zzz"), new Map());
});

test("a match three levels deep shows all three ancestors expanded", () => {
  const folders: Folder[] = [
    { id: "a", name: "A", createdAt: 1, collapsed: true },
    { id: "b", name: "B", createdAt: 1, parentId: "a", collapsed: true },
    { id: "c", name: "C", createdAt: 1, parentId: "b", collapsed: true },
    { id: "d", name: "D", createdAt: 1, collapsed: true },
  ];
  const deep = makeChar({ id: "deep", folderId: "c" });
  assert.deepEqual(
    visibleFolders(folders, [deep], "deep"),
    new Map([
      ["a", { expanded: true }],
      ["b", { expanded: true }],
      ["c", { expanded: true }],
    ]),
  );
});

test("a match whose folderId names a missing folder does not show anything", () => {
  const folders: Folder[] = [{ id: "camp", name: "Camp", createdAt: 1 }];
  const lost = makeChar({ id: "lost", folderId: "gone" });
  assert.deepEqual(visibleFolders(folders, [lost], "lost"), new Map());
});

const CHARACTER_ITEM_FOLDER = "trips";

test("the spec example: a folder's move targets list Uncategorized first, leave out its subtree and mark clashes and its current parent", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("day1", "Day 1", "trips"),
    folder("camp", "Camp"),
    folder("misc", "Misc"),
    folder("misc-trips", "Trips", "misc"),
  ];
  assert.deepEqual(moveTargets(folders, { kind: "folder", id: "trips" }), [
    { id: null, name: "Uncategorized", depth: 0, state: "free" },
    { id: "roads", name: "Roads", depth: 0, state: "current" },
    { id: "camp", name: "Camp", depth: 0, state: "free" },
    { id: "misc", name: "Misc", depth: 0, state: "clash" },
    { id: "misc-trips", name: "Trips", depth: 1, state: "free" },
  ]);
});

test("a folder's move targets leave out every folder below it, at any depth", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("day1", "Day 1", "trips"),
    folder("night", "Night", "day1"),
    folder("camp", "Camp"),
  ];
  assert.deepEqual(moveTargets(folders, { kind: "folder", id: "trips" }).map(row => row.id), [null, "roads", "camp"]);
});

test("a clash ignores letter case and surrounding spaces", () => {
  const folders = [
    folder("trips", "Trips"),
    folder("misc", "Misc"),
    folder("misc-child", " trips ", "misc"),
  ];
  assert.deepEqual(moveTargets(folders, { kind: "folder", id: "trips" }), [
    { id: null, name: "Uncategorized", depth: 0, state: "current" },
    { id: "misc", name: "Misc", depth: 0, state: "clash" },
    { id: "misc-child", name: " trips ", depth: 1, state: "free" },
  ]);
});

test("a top-level folder's current place is Uncategorized", () => {
  const folders = [folder("camp", "Camp"), folder("misc", "Misc")];
  assert.deepEqual(moveTargets(folders, { kind: "folder", id: "camp" }), [
    { id: null, name: "Uncategorized", depth: 0, state: "current" },
    { id: "misc", name: "Misc", depth: 0, state: "free" },
  ]);
});

test("a character's move targets list every folder and Uncategorized, marking only its current place", () => {
  const folders = [folder("roads", "Roads"), folder("trips", "Trips", "roads"), folder("camp", "Camp")];
  assert.deepEqual(moveTargets(folders, { kind: "character", folderId: CHARACTER_ITEM_FOLDER }), [
    { id: null, name: "Uncategorized", depth: 0, state: "free" },
    { id: "roads", name: "Roads", depth: 0, state: "free" },
    { id: "trips", name: "Trips", depth: 1, state: "current" },
    { id: "camp", name: "Camp", depth: 0, state: "free" },
  ]);
  assert.deepEqual(
    moveTargets(folders, { kind: "character", folderId: null }).map(row => row.state),
    ["current", "free", "free", "free"],
  );
});

test("canMoveFolder accepts only a free target: never itself, its subtree, its current parent or a clash", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("day1", "Day 1", "trips"),
    folder("night", "Night", "day1"),
    folder("camp", "Camp"),
    folder("misc", "Misc"),
    folder("misc-trips", "Trips", "misc"),
  ];
  assert.equal(canMoveFolder(folders, "trips", "trips"), false);
  assert.equal(canMoveFolder(folders, "trips", "day1"), false);
  assert.equal(canMoveFolder(folders, "trips", "night"), false);
  assert.equal(canMoveFolder(folders, "trips", "roads"), false);
  assert.equal(canMoveFolder(folders, "trips", "misc"), false);
  assert.equal(canMoveFolder(folders, "trips", "missing"), false);
  assert.equal(canMoveFolder(folders, "trips", "camp"), true);
  assert.equal(canMoveFolder(folders, "trips", null), true);
  assert.equal(canMoveFolder(folders, "trips", "misc-trips"), true);
});

test("canMoveFolder refuses a folder that does not exist", () => {
  assert.equal(canMoveFolder([folder("camp", "Camp")], "missing", null), false);
});

test("folderMoveProblem names why a folder cannot go to a place", () => {
  const folders = [folder("trips", "Trips"), folder("camp", "Camp"), folder("camp-child", "trips", "camp")];
  assert.equal(folderMoveProblem(folders, "trips", "trips"), "forbidden");
  assert.equal(folderMoveProblem(folders, "trips", "camp"), "clash");
  assert.equal(folderMoveProblem(folders, "trips", null), "current");
  assert.equal(folderMoveProblem(folders, "camp", "trips"), null);
  assert.equal(folderMoveProblem(folders, "camp-child", null), "clash");
  assert.equal(folderMoveProblem(folders, "camp-child", "missing"), "missing");
});

test("a dragged folder is refused on itself, on its subfolder at depth, on a clashing folder and on its current parent", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("day1", "Day 1", "trips"),
    folder("night", "Night", "day1"),
    folder("camp", "Camp"),
    folder("misc", "Misc"),
    folder("misc-trips", "Trips", "misc"),
  ];
  const item = { kind: "folder" as const, id: "trips" };
  assert.equal(dropAllowed(folders, item, "trips"), false);
  assert.equal(dropAllowed(folders, item, "night"), false);
  assert.equal(dropAllowed(folders, item, "misc"), false);
  assert.equal(dropAllowed(folders, item, "roads"), false);
});

test("a dragged folder is allowed onto a free folder and onto Uncategorized", () => {
  const folders = [
    folder("roads", "Roads"),
    folder("trips", "Trips", "roads"),
    folder("camp", "Camp"),
  ];
  const item = { kind: "folder" as const, id: "trips" };
  assert.equal(dropAllowed(folders, item, "camp"), true);
  assert.equal(dropAllowed(folders, item, null), true);
  assert.equal(dropAllowed(folders, { kind: "folder", id: "camp" }, null), false);
});

test("a dragged character is refused on its own folder and allowed on any other folder or Uncategorized", () => {
  const folders = [folder("roads", "Roads"), folder("trips", "Trips", "roads"), folder("camp", "Camp")];
  const inTrips = { kind: "character" as const, folderId: "trips" };
  assert.equal(dropAllowed(folders, inTrips, "trips"), false);
  assert.equal(dropAllowed(folders, inTrips, "camp"), true);
  assert.equal(dropAllowed(folders, inTrips, "roads"), true);
  assert.equal(dropAllowed(folders, inTrips, null), true);
  const uncategorized = { kind: "character" as const, folderId: null };
  assert.equal(dropAllowed(folders, uncategorized, null), false);
  assert.equal(dropAllowed(folders, uncategorized, "camp"), true);
});
