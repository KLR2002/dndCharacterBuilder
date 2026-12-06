import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { dropTargetAt, type HeaderRect } from "./dropTarget";

const DROP_PRESS_WINDOW_MS = 300;

export type DraggedEntry = {
  characterId: string;
  /** A copy of the entry's visible content, drawn while it is picked up. */
  preview: ReactNode;
  /** The entry's window rectangle when the drag began. */
  rect: { x: number; y: number; width: number; height: number };
};

// Home's drag state. Pointers are window coordinates. Folder header rectangles are measured once, when a
// drag begins: the list does not scroll while an entry is held (the page turns scrolling off).
export function useCharacterDrag(onDrop: (characterId: string, folderId: string) => void) {
  const [dragging, setDragging] = useState<DraggedEntry | null>(null);
  const [hoveredFolderId, setHoveredFolderId] = useState<string | null>(null);
  const pointerX = useSharedValue(0);
  const pointerY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  });

  const headers = useRef(new Map<string, View>());
  const entries = useRef(new Map<string, View>());
  const rects = useRef<HeaderRect[]>([]);
  const active = useRef<DraggedEntry | null>(null);
  // A press that has started and waits for its window rectangle before it becomes a drag.
  const pending = useRef<object | null>(null);
  const hovered = useRef<string | null>(null);
  const droppedRecently = useRef(false);

  const registerHeader = useCallback((folderId: string, node: View | null) => {
    if (node) headers.current.set(folderId, node);
    else headers.current.delete(folderId);
  }, []);

  const registerEntry = useCallback((characterId: string, node: View | null) => {
    if (node) entries.current.set(characterId, node);
    else entries.current.delete(characterId);
  }, []);

  const setHover = (folderId: string | null) => {
    if (hovered.current === folderId) return;
    hovered.current = folderId;
    setHoveredFolderId(folderId);
  };

  const reset = () => {
    active.current = null;
    rects.current = [];
    setHover(null);
    setDragging(null);
  };

  const begin = (entry: DraggedEntry, x: number, y: number) => {
    active.current = entry;
    startX.value = x;
    startY.value = y;
    pointerX.value = x;
    pointerY.value = y;
    rects.current = [];
    setDragging(entry);
    const measured = [...headers.current].map(
      ([id, node]) =>
        new Promise<HeaderRect>(resolve =>
          node.measureInWindow((mx, my, width, height) => resolve({ id, x: mx, y: my, width, height })),
        ),
    );
    void Promise.all(measured).then(list => {
      if (active.current === entry) rects.current = list;
    });
  };

  // A press has held long enough (or moved far enough on web): the entry is picked up once its rectangle is read.
  const start = (characterId: string, preview: ReactNode, x: number, y: number) => {
    const token = {};
    pending.current = token;
    entries.current.get(characterId)?.measureInWindow((wx, wy, width, height) => {
      if (pending.current !== token) return;
      pending.current = null;
      begin({ characterId, preview, rect: { x: wx, y: wy, width, height } }, x, y);
    });
  };

  const move = (x: number, y: number) => {
    if (!active.current) return;
    pointerX.value = x;
    pointerY.value = y;
    setHover(dropTargetAt({ x, y }, rects.current));
  };

  const finish = (x: number, y: number) => {
    pending.current = null;
    const entry = active.current;
    if (!entry) return;
    const target = dropTargetAt({ x, y }, rects.current);
    reset();
    // The release can also reach the entry's press handler as a tap; swallowPress marks it for a short window.
    droppedRecently.current = true;
    setTimeout(() => {
      droppedRecently.current = false;
    }, DROP_PRESS_WINDOW_MS);
    if (target !== null) onDropRef.current(entry.characterId, target);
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
    hoveredFolderId,
    pointerX,
    pointerY,
    startX,
    startY,
    registerHeader,
    registerEntry,
    start,
    move,
    finish,
    cancel,
    swallowPress,
  };
}

export type CharacterDrag = ReturnType<typeof useCharacterDrag>;
