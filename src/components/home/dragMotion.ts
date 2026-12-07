// A folder header under a held pointer expands after this long during a drag.
export const HOVER_EXPAND_MS = 700;
// The pointer within this many window pixels of the list's top or of the screen's bottom scrolls the list.
export const AUTOSCROLL_EDGE_PX = 80;
// Each scroll step moves the list this far, once per tick.
export const AUTOSCROLL_STEP_PX = 12;
export const AUTOSCROLL_TICK_MS = 16;

/** A folder header the pointer rests on. `fired` is set once it has expanded, so it expands only once. */
export type HoverTimer = { folderId: string; startedAt: number; fired: boolean };

/**
 * One drag tick of the hover rule. `hoveredId` is the header under the pointer whether or not the drop is
 * allowed there. A collapsed header expands after HOVER_EXPAND_MS; the dragged folder's own header never does.
 */
export function hoverStep(
  timer: HoverTimer | null,
  hoveredId: string | null,
  collapsedIds: ReadonlySet<string>,
  nowMs: number,
  draggedId: string | null,
): { timer: HoverTimer | null; expandId: string | null } {
  if (hoveredId === null || hoveredId === draggedId || !collapsedIds.has(hoveredId)) {
    return { timer: null, expandId: null };
  }
  if (timer === null || timer.folderId !== hoveredId) {
    return { timer: { folderId: hoveredId, startedAt: nowMs, fired: false }, expandId: null };
  }
  if (timer.fired || nowMs - timer.startedAt < HOVER_EXPAND_MS) return { timer, expandId: null };
  return { timer: { ...timer, fired: true }, expandId: hoveredId };
}

/**
 * Which way the list scrolls while the pointer is held near its edges: -1 up, 1 down, 0 none. The top zone is
 * the band under `topEdge` (and anything above it); the bottom zone is the band above `bottomEdge` (and anything
 * below it). A pointer exactly on a zone's inner border is outside it.
 */
export function autoScrollDirection(pointerY: number, topEdge: number, bottomEdge: number, edgePx: number): -1 | 0 | 1 {
  if (pointerY < topEdge + edgePx) return -1;
  if (pointerY > bottomEdge - edgePx) return 1;
  return 0;
}
