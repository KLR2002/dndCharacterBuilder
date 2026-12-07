import { test } from "node:test";
import assert from "node:assert/strict";
import { autoScrollDirection, hoverStep, HOVER_EXPAND_MS, type HoverTimer } from "../src/components/home/dragMotion.ts";

const collapsed = new Set(["trips"]);

test("the pointer in the middle of the list does not scroll it", () => {
  assert.equal(autoScrollDirection(400, 100, 800, 80), 0);
});

test("the pointer inside the top zone scrolls up", () => {
  assert.equal(autoScrollDirection(150, 100, 800, 80), -1);
});

test("the pointer inside the bottom zone scrolls down", () => {
  assert.equal(autoScrollDirection(750, 100, 800, 80), 1);
});

test("the pointer exactly on the zone borders does not scroll", () => {
  assert.equal(autoScrollDirection(180, 100, 800, 80), 0);
  assert.equal(autoScrollDirection(720, 100, 800, 80), 0);
});

test("the pointer above the top edge scrolls up and below the bottom edge scrolls down", () => {
  assert.equal(autoScrollDirection(50, 100, 800, 80), -1);
  assert.equal(autoScrollDirection(850, 100, 800, 80), 1);
});

test("hovering a collapsed folder starts timing without expanding it", () => {
  const step = hoverStep(null, "trips", collapsed, 1000, null);
  assert.equal(step.expandId, null);
  assert.deepEqual(step.timer, { folderId: "trips", startedAt: 1000, fired: false });
});

test("the folder expands once the pointer has rested on it for the hover delay", () => {
  const timer: HoverTimer = { folderId: "trips", startedAt: 1000, fired: false };
  assert.equal(hoverStep(timer, "trips", collapsed, 1000 + HOVER_EXPAND_MS - 1, null).expandId, null);
  assert.equal(hoverStep(timer, "trips", collapsed, 1000 + HOVER_EXPAND_MS, null).expandId, "trips");
});

test("leaving the header cancels the timer, and re-entering restarts it", () => {
  const timer: HoverTimer = { folderId: "trips", startedAt: 1000, fired: false };
  const left = hoverStep(timer, null, collapsed, 1300, null);
  assert.equal(left.timer, null);
  assert.equal(left.expandId, null);

  const back = hoverStep(left.timer, "trips", collapsed, 1400, null);
  assert.deepEqual(back.timer, { folderId: "trips", startedAt: 1400, fired: false });
  assert.equal(hoverStep(back.timer, "trips", collapsed, 1400 + HOVER_EXPAND_MS - 1, null).expandId, null);
  assert.equal(hoverStep(back.timer, "trips", collapsed, 1400 + HOVER_EXPAND_MS, null).expandId, "trips");
});

test("moving straight from one collapsed header to another starts the second header's timer at the switch", () => {
  const both = new Set(["trips", "camp"]);
  const onTrips: HoverTimer = { folderId: "trips", startedAt: 1000, fired: false };
  const switched = hoverStep(onTrips, "camp", both, 1600, null);
  assert.equal(switched.expandId, null);
  assert.deepEqual(switched.timer, { folderId: "camp", startedAt: 1600, fired: false });
  assert.equal(hoverStep(switched.timer, "camp", both, 1600 + HOVER_EXPAND_MS - 1, null).expandId, null);
  assert.equal(hoverStep(switched.timer, "camp", both, 1600 + HOVER_EXPAND_MS, null).expandId, "camp");
});

test("a folder that already fired expands only once while it stays under the pointer", () => {
  const fired: HoverTimer = { folderId: "trips", startedAt: 1000, fired: true };
  assert.equal(hoverStep(fired, "trips", collapsed, 2000, null).expandId, null);
});

test("an expanded folder never starts a timer", () => {
  const step = hoverStep(null, "trips", new Set<string>(), 1000, null);
  assert.equal(step.timer, null);
  assert.equal(hoverStep(step.timer, "trips", new Set<string>(), 5000, null).expandId, null);
});

test("the folder being dragged never expands", () => {
  const timer: HoverTimer = { folderId: "trips", startedAt: 1000, fired: false };
  assert.equal(hoverStep(timer, "trips", collapsed, 5000, "trips").expandId, null);
});

test("no hovered header returns no timer", () => {
  assert.deepEqual(hoverStep(null, null, collapsed, 1000, null), { timer: null, expandId: null });
});
