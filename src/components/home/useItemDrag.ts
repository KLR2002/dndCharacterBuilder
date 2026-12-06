import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { dropTargetAt, type HeaderRect, UNCATEGORIZED_DROP_ID } from "./dropTarget";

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
};

const entryKey = (item: DragItem) => `${item.kind}:${item.id}`;

const folderIdOf = (targetId: string) => (targetId === UNCATEGORIZED_DROP_ID ? null : targetId);

// Home's drag state. Pointers are window coordinates. Target rectangles (folder headers and the Uncategorized
// zone) are measured once the drag has rendered: the list does not scroll while an item is held.
export function useItemDrag({ onDrop, isAllowed }: DragOptions) {
  const [dragging, setDragging] = useState<DraggedItem | null>(null);
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const pointerX = useSharedValue(0);
  const pointerY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const optionsRef = useRef({ onDrop, isAllowed });
  useEffect(() => {
    optionsRef.current = { onDrop, isAllowed };
  });

  const targets = useRef(new Map<string, View>());
  const entries = useRef(new Map<string, View>());
  const rects = useRef<HeaderRect[]>([]);
  const active = useRef<DraggedItem | null>(null);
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

  // Targets are measured after the drag has rendered, so a zone that mounts with the drag is measured too.
  useEffect(() => {
    if (!dragging) return;
    let current = true;
    const measured = [...targets.current].map(
      ([id, node]) =>
        new Promise<HeaderRect>(resolve =>
          node.measureInWindow((mx, my, width, height) => resolve({ id, x: mx, y: my, width, height })),
        ),
    );
    void Promise.all(measured).then(list => {
      if (current) rects.current = list;
    });
    return () => {
      current = false;
    };
  }, [dragging]);

  const setHover = (targetId: string | null) => {
    if (hovered.current === targetId) return;
    hovered.current = targetId;
    setHoveredTargetId(targetId);
  };

  // The target under the pointer, or null when it is empty or the rule refuses the item there.
  const allowedTargetAt = (item: DragItem, x: number, y: number): string | null => {
    const hit = dropTargetAt({ x, y }, rects.current);
    if (hit === null) return null;
    return optionsRef.current.isAllowed(item, folderIdOf(hit)) ? hit : null;
  };

  const reset = () => {
    active.current = null;
    rects.current = [];
    setHover(null);
    setDragging(null);
  };

  const begin = (entry: DraggedItem, x: number, y: number) => {
    active.current = entry;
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

  return {
    dragging,
    hoveredTargetId,
    pointerX,
    pointerY,
    startX,
    startY,
    registerTarget,
    registerEntry,
    start,
    move,
    finish,
    cancel,
    swallowPress,
  };
}

export type ItemDrag = ReturnType<typeof useItemDrag>;
