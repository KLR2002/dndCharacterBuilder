import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { CharacterDrag } from "./useCharacterDrag";
import { StyleSheet } from "react-native";

// The picked-up entry, drawn above the list where it was and following the pointer by the distance it moved.
export function DragPreview({ drag }: { drag: CharacterDrag }) {
  const { dragging, pointerX, pointerY, startX, startY } = drag;
  const movement = useAnimatedStyle(() => ({
    transform: [{ translateX: pointerX.value - startX.value }, { translateY: pointerY.value - startY.value }],
  }));
  if (!dragging) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.preview,
        { left: dragging.rect.x, top: dragging.rect.y, width: dragging.rect.width },
        movement,
      ]}
    >
      {dragging.preview}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  preview: {
    position: "absolute",
    zIndex: 10,
    elevation: 10,
    opacity: 0.92,
  },
});
