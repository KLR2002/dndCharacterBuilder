import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from "react-native";
import { useWindowDimensions } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { dropTargetAt, type HeaderRect, shiftRects, UNCATEGORIZED_DROP_ID } from "./dropTarget";
import { AUTOSCROLL_EDGE_PX, AUTOSCROLL_STEP_PX, AUTOSCROLL_TICK_MS, autoScrollDirection, type HoverTimer, hoverStep } from "./dragMotion";

const DROP_PRESS_WINDOW_MS = 300;

/** A character entry or a folder header, picked up by a press. */
export type DragItem = { kind: "character" | "folder"; id: string };

export type DraggedItem = {
  item: DragItem;
  /** A copy of the item's visible content, drawn while it is picked up. */
  preview: ReactNode;
  /** The item's window rectangle when the drag began. */
  rect: { x: number; y: number; width: number; height: number };
};

type DragOptions = {
  /** A release over a target the item may go to. `folderId` is null for Uncategorized. */
  onDrop: (item: DragItem, folderId: string | null) => void;
  /** Whether a drop of `item` on `folderId` (null: Uncategorized) is allowed. */
  isAllowed: (item: DragItem, folderId: string | null) => boolean;
  /** The folders shown collapsed on Home: a header under the pointer for HOVER_EXPAND_MS expands. */
  collapsedFolderIds: ReadonlySet<string>;
  /** Expands a folder the pointer rested on during a drag. */
  onHoverExpand: (folderId: string) => void;
  /** The list's scroll view, scrolled programmatically near an edge. */
  list: RefObject<ScrollView | null>;
  /** The area the list fills, below the header bar: its top edge starts the top scroll zone. */
  listArea: RefObject<View | null>;
};

const entryKey = (item: DragItem) => `${item.kind}:${item.id}`;

const folderIdOf = (targetId: string) => (targetId === UNCATEGORIZED_DROP_ID ? null : targetId);

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

// Home's drag state. Pointers are window coordinates.
//
// Target rectangles (folder headers and the Uncategorized zone) are measured once the drag has rendered. They are then
// kept in step with the list: each scroll event shifts the scrolled headers by the scroll delta (the Uncategorized zone
// is pinned over the list and does not move), and a content size change (a folder
// expanded during the drag) measures them again. The pointer is held still while the list scrolls, so every tick
// re-reads the target under the last pointer position.
export function useItemDrag({ onDrop, isAllowed, collapsedFolderIds, onHoverExpand, list, listArea }: DragOptions) {
  const [dragging, setDragging] = useState<DraggedItem | null>(null);
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const pointerX = useSharedValue(0);
  const pointerY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const { height: screenHeight } = useWindowDimensions();

  const optionsRef = useRef({ onDrop, isAllowed, collapsedFolderIds, onHoverExpand, screenHeight });
  useEffect(() => {
    optionsRef.current = { onDrop, isAllowed, collapsedFolderIds, onHoverExpand, screenHeight };
  });

  const targets = useRef(new Map<string, View>());
  const entries = useRef(new Map<string, View>());
  const rects = useRef<HeaderRect[]>([]);
  const listTop = useRef<number | null>(null);
  const measureToken = useRef(0);
  const scroll = useRef({ y: 0, max: 0, contentHeight: 0, layoutHeight: 0 });
  const active = useRef<DraggedItem | null>(null);
  const lastPoint = useRef({ x: 0, y: 0 });
  const hoverTimer = useRef<HoverTimer | null>(null);
  // A press that has started and waits for its window rectangle before it becomes a drag.
  const pending = useRef<object | null>(null);
  const hovered = useRef<string | null>(null);
  const droppedRecently = useRef(false);

  const registerTarget = useCallback((targetId: string, node: View | null) => {
    if (node) targets.current.set(targetId, node);
    else targets.current.delete(targetId);
  }, []);

  const registerEntry = useCallback((item: DragItem, node: View | null) => {
    if (node) entries.current.set(entryKey(item), node);
    else entries.current.delete(entryKey(item));
  }, []);

  // Measures every target and the top of the list area. A measurement that a newer one has overtaken is dropped.
  const measureAll = useCallback((area: View | null) => {
    const token = ++measureToken.current;
    const measured = [...targets.current].map(
      ([id, node]) =>
        new Promise<HeaderRect>(resolve =>
          node.measureInWindow((mx, my, width, height) => resolve({ id, x: mx, y: my, width, height })),
        ),
    );
    void Promise.all(measured).then(results => {
      if (token === measureToken.current) rects.current = results;
    });
    area?.measureInWindow((_x, y) => {
      if (token === measureToken.current) listTop.current = y;
    });
  }, []);

  useEffect(() => {
    if (dragging) measureAll(listArea.current);
  }, [dragging, measureAll, listArea]);

  const setHover = useCallback((targetId: string | null) => {
    if (hovered.current === targetId) return;
    hovered.current = targetId;
    setHoveredTargetId(targetId);
  }, []);

  // The target under the pointer, whether or not the rule allows it. A point above the list area is over the header
  // bar: a header the list has scrolled under that bar is clipped, so it is not a target.
  const targetAt = useCallback((x: number, y: number): string | null => {
    if (listTop.current !== null && y < listTop.current) return null;
    return dropTargetAt({ x, y }, rects.current);
  }, []);

  // The target under the pointer, or null when it is empty or the rule refuses the item there.
  const allowedTargetAt = useCallback((item: DragItem, x: number, y: number): string | null => {
    const hit = targetAt(x, y);
    if (hit === null) return null;
    return optionsRef.current.isAllowed(item, folderIdOf(hit)) ? hit : null;
  }, [targetAt]);

  // Once per tick while a drag is in progress: scroll near an edge, expand a header held long enough, and
  // re-read the highlighted target from the last pointer position.
  useEffect(() => {
    if (!dragging) return;
    const tick = () => {
      const entry = active.current;
      if (!entry) return;
      const point = lastPoint.current;

      const top = listTop.current;
      if (top !== null) {
        const direction = autoScrollDirection(point.y, top, optionsRef.current.screenHeight, AUTOSCROLL_EDGE_PX);
        const current = scroll.current.y;
        const next = clamp(current + direction * AUTOSCROLL_STEP_PX, 0, scroll.current.max);
        if (direction !== 0 && next !== current) list.current?.scrollTo({ y: next, animated: false });
      }

      const draggedId = entry.item.kind === "folder" ? entry.item.id : null;
      const step = hoverStep(
        hoverTimer.current,
        targetAt(point.x, point.y),
        optionsRef.current.collapsedFolderIds,
        Date.now(),
        draggedId,
      );
      hoverTimer.current = step.timer;
      if (step.expandId !== null) optionsRef.current.onHoverExpand(step.expandId);

      setHover(allowedTargetAt(entry.item, point.x, point.y));
    };
    const interval = setInterval(tick, AUTOSCROLL_TICK_MS);
    return () => clearInterval(interval);
  }, [dragging, setHover, list, targetAt, allowedTargetAt]);

  const reset = () => {
    active.current = null;
    measureToken.current++;
    rects.current = [];
    hoverTimer.current = null;
    setHover(null);
    setDragging(null);
  };

  const begin = (entry: DraggedItem, x: number, y: number) => {
    active.current = entry;
    lastPoint.current = { x, y };
    startX.value = x;
    startY.value = y;
    pointerX.value = x;
    pointerY.value = y;
    rects.current = [];
    setDragging(entry);
  };

  // A press has held long enough (or moved far enough on web): the item is picked up once its rectangle is read.
  const start = (item: DragItem, preview: ReactNode, x: number, y: number) => {
    const token = {};
    pending.current = token;
    entries.current.get(entryKey(item))?.measureInWindow((wx, wy, width, height) => {
      if (pending.current !== token) return;
      pending.current = null;
      begin({ item, preview, rect: { x: wx, y: wy, width, height } }, x, y);
    });
  };

  const move = (x: number, y: number) => {
    const entry = active.current;
    if (!entry) return;
    lastPoint.current = { x, y };
    pointerX.value = x;
    pointerY.value = y;
    setHover(allowedTargetAt(entry.item, x, y));
  };

  const finish = (x: number, y: number) => {
    pending.current = null;
    const entry = active.current;
    if (!entry) return;
    const target = allowedTargetAt(entry.item, x, y);
    reset();
    // The release can also reach the item's press handler as a tap; swallowPress marks it for a short window.
    droppedRecently.current = true;
    setTimeout(() => {
      droppedRecently.current = false;
    }, DROP_PRESS_WINDOW_MS);
    if (target !== null) optionsRef.current.onDrop(entry.item, folderIdOf(target));
  };

  const swallowPress = () => {
    const was = droppedRecently.current;
    droppedRecently.current = false;
    return was;
  };

  const cancel = () => {
    pending.current = null;
    if (active.current) reset();
  };

  // The list's scroll events: the offset and the furthest offset are tracked, and the target rectangles move with the
  // list, so a target is hit where it is drawn.
  const onListScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const delta = contentOffset.y - scroll.current.y;
    scroll.current = {
      y: contentOffset.y,
      contentHeight: contentSize.height,
      layoutHeight: layoutMeasurement.height,
      max: Math.max(0, contentSize.height - layoutMeasurement.height),
    };
    if (delta !== 0 && active.current) {
      rects.current = shiftRects(rects.current, delta, [UNCATEGORIZED_DROP_ID]);
    }
  };

  const onListLayout = (e: LayoutChangeEvent) => {
    const layoutHeight = e.nativeEvent.layout.height;
    scroll.current = { ...scroll.current, layoutHeight, max: Math.max(0, scroll.current.contentHeight - layoutHeight) };
  };

  // A content size change while dragging is a folder expanding (or collapsing): the targets below it have moved.
  const onListContentSize = (_width: number, height: number) => {
    scroll.current = { ...scroll.current, contentHeight: height, max: Math.max(0, height - scroll.current.layoutHeight) };
    if (active.current) measureAll(listArea.current);
  };

  return {
    dragging,
    hoveredTargetId,
    pointerX,
    pointerY,
    startX,
    startY,
    registerTarget,
    registerEntry,
    onListScroll,
    onListLayout,
    onListContentSize,
    start,
    move,
    finish,
    cancel,
    swallowPress,
  };
}

export type ItemDrag = ReturnType<typeof useItemDrag>;
