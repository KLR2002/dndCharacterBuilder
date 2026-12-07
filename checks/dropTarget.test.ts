import { test } from "node:test";
import assert from "node:assert/strict";
import { dropTargetAt, type HeaderRect, shiftRects } from "../src/components/home/dropTarget.ts";

const rect = (id: string, x: number, y: number, width: number, height: number): HeaderRect => ({ id, x, y, width, height });

test("a point inside a header rectangle returns that header", () => {
  const rects = [rect("camp", 10, 100, 300, 40)];
  assert.equal(dropTargetAt({ x: 50, y: 120 }, rects), "camp");
});

test("the left and top edges are inside, the right and bottom edges are outside", () => {
  const rects = [rect("camp", 10, 100, 300, 40)];
  assert.equal(dropTargetAt({ x: 10, y: 100 }, rects), "camp");
  assert.equal(dropTargetAt({ x: 309, y: 139 }, rects), "camp");
  assert.equal(dropTargetAt({ x: 310, y: 120 }, rects), null);
  assert.equal(dropTargetAt({ x: 50, y: 140 }, rects), null);
  assert.equal(dropTargetAt({ x: 9, y: 120 }, rects), null);
  assert.equal(dropTargetAt({ x: 50, y: 99 }, rects), null);
});

test("a point between two headers returns null", () => {
  const rects = [rect("camp", 10, 100, 300, 40), rect("trips", 10, 160, 300, 40)];
  assert.equal(dropTargetAt({ x: 50, y: 150 }, rects), null);
  assert.equal(dropTargetAt({ x: 50, y: 165 }, rects), "trips");
});

test("with overlapping rectangles the one listed last wins, the header drawn on top", () => {
  const rects = [rect("trips", 10, 100, 300, 80), rect("day1", 30, 130, 260, 40)];
  assert.equal(dropTargetAt({ x: 50, y: 140 }, rects), "day1");
  assert.equal(dropTargetAt({ x: 50, y: 110 }, rects), "trips");
});

test("no rectangles returns null", () => {
  assert.equal(dropTargetAt({ x: 0, y: 0 }, []), null);
});

test("shifting by a scroll delta moves the scrolled headers and leaves a pinned zone where it is", () => {
  const rects = [rect("camp", 10, 100, 300, 40), rect("trips", 10, 160, 300, 40), rect("__uncategorized__", 10, 20, 300, 50)];
  const shifted = shiftRects(rects, 30, ["__uncategorized__"]);
  assert.deepEqual(shifted, [
    rect("camp", 10, 70, 300, 40),
    rect("trips", 10, 130, 300, 40),
    rect("__uncategorized__", 10, 20, 300, 50),
  ]);
});
