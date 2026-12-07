import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import type { DragItem, ItemDrag } from "./useItemDrag";

// Touch: a hold of this many milliseconds picks the entry up; a quick swipe fails the gesture and scrolls.
const TOUCH_HOLD_MS = 400;
// Web with a mouse: a mouse cannot scroll by dragging, so a press that moves this far picks the entry up without a hold.
const WEB_MIN_DISTANCE = 6;

// Native platforms and touch browsers pick an entry up with the hold; a fine pointer on web picks up on a short move.
function picksUpAfterHold(): boolean {
  if (Platform.OS !== "web") return true;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(pointer: coarse)").matches;
}

type DraggableEntryProps = {
  item: DragItem;
  preview: ReactNode;
  drag: ItemDrag;
  children: ReactNode;
};

export function DraggableEntry({ item, preview, drag, children }: DraggableEntryProps) {
  const holds = picksUpAfterHold();
  const pan = Gesture.Pan().runOnJS(true);
  if (holds) pan.activateAfterLongPress(TOUCH_HOLD_MS);
  else pan.minDistance(WEB_MIN_DISTANCE);

  pan
    .onStart(e => drag.start(item, preview, e.absoluteX, e.absoluteY))
    .onUpdate(e => drag.move(e.absoluteX, e.absoluteY))
    // `success` is false when the gesture failed or was cancelled while active: that is not a release over a target.
    .onEnd((e, success) => {
      if (success) drag.finish(e.absoluteX, e.absoluteY);
      else drag.cancel();
    })
    .onFinalize(() => drag.cancel());

  return (
    // A touch pans vertically, so a swipe on a row scrolls the list; the hold still picks the entry up.
    <GestureDetector gesture={pan} touchAction={holds ? "pan-y" : "none"}>
      <View
        ref={node => drag.registerEntry(item, node)}
        collapsable={false}
        style={{ flex: 1, minWidth: 0 }}
      >
        {children}
      </View>
    </GestureDetector>
  );
}
