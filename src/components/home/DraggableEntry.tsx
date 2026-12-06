import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import type { CharacterDrag } from "./useCharacterDrag";

// Touch: a hold of this many milliseconds picks the entry up; a quick swipe fails the gesture and scrolls.
const TOUCH_HOLD_MS = 400;
// Web: a mouse cannot scroll by dragging, so a press that moves this far picks the entry up without a hold.
const WEB_MIN_DISTANCE = 6;

type DraggableEntryProps = {
  characterId: string;
  preview: ReactNode;
  drag: CharacterDrag;
  children: ReactNode;
};

export function DraggableEntry({ characterId, preview, drag, children }: DraggableEntryProps) {
  const pan = Gesture.Pan().runOnJS(true);
  if (Platform.OS === "web") pan.minDistance(WEB_MIN_DISTANCE);
  else pan.activateAfterLongPress(TOUCH_HOLD_MS);

  pan
    .onStart(e => drag.start(characterId, preview, e.absoluteX, e.absoluteY))
    .onUpdate(e => drag.move(e.absoluteX, e.absoluteY))
    .onEnd(e => drag.finish(e.absoluteX, e.absoluteY))
    .onFinalize(() => drag.cancel());

  return (
    <GestureDetector gesture={pan}>
      <View
        ref={node => drag.registerEntry(characterId, node)}
        collapsable={false}
        style={{ flex: 1, minWidth: 0 }}
      >
        {children}
      </View>
    </GestureDetector>
  );
}
