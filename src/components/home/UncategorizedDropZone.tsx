import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { UNCATEGORIZED_DROP_ID } from "./dropTarget";

type UncategorizedDropZoneProps = {
  highlighted: boolean;
  registerTarget: (targetId: string, node: View | null) => void;
};

// Mounted only while a drag is in progress, pinned over the top of the list. It covers the list's first rows
// rather than pushing the list down, so the rows under the pointer stay where they were when the drag began.
export function UncategorizedDropZone({ highlighted, registerTarget }: UncategorizedDropZoneProps) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View
        testID="uncategorized-drop-zone"
        ref={node => registerTarget(UNCATEGORIZED_DROP_ID, node)}
        style={[
          styles.zone,
          highlighted
            ? { backgroundColor: theme.surfaceHighlight, borderColor: theme.accent }
            : { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="albums-outline" size={18} color={theme.textMuted} />
        <Text style={[styles.label, { color: theme.textSecondary }]}>Uncategorized</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    elevation: 5,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  zone: {
    width: "100%",
    maxWidth: 1200,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "bold",
  },
});
