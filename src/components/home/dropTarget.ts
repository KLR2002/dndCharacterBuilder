export type HeaderRect = { id: string; x: number; y: number; width: number; height: number };

/** The target id of the Uncategorized drop zone. Generated folder ids never equal it. */
export const UNCATEGORIZED_DROP_ID = "__uncategorized__";

/** Moves the rectangles with a list scroll by `delta`; the pinned ids (targets that do not scroll) keep their place. */
export function shiftRects(rects: readonly HeaderRect[], delta: number, pinnedIds: readonly string[]): HeaderRect[] {
  return rects.map(r => (pinnedIds.includes(r.id) ? r : { ...r, y: r.y - delta }));
}

// Window coordinates. The left and top edges belong to a rectangle, the right and bottom edges do not.
// Rectangles are listed in render order, so where two overlap the one listed last is drawn on top and wins.
export function dropTargetAt(point: { x: number; y: number }, rects: readonly HeaderRect[]): string | null {
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i];
    if (point.x >= r.x && point.x < r.x + r.width && point.y >= r.y && point.y < r.y + r.height) return r.id;
  }
  return null;
}
