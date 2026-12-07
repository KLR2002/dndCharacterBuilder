import Ionicons from "@expo/vector-icons/Ionicons";
import { ComponentProps } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { Modal } from "../ui/Modal";

export type FolderActionEntry = {
  key: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  accessibilityLabel?: string;
  destructive?: boolean;
  onPress: () => void;
};

type FolderActionsMenuProps = {
  folderName: string;
  entries: FolderActionEntry[];
  onClose: () => void;
};

/** Mounted only while open: the page renders it conditionally, so a closed menu never lingers over the next dialog. */
export function FolderActionsMenu({ folderName, entries, onClose }: FolderActionsMenuProps) {
  const { theme } = useAppTheme();

  return (
    <Modal visible onClose={onClose} title={folderName}>
      {entries.map(entry => {
        const color = entry.destructive ? theme.danger : theme.text;
        return (
          <Pressable
            key={entry.key}
            accessibilityRole="button"
            accessibilityLabel={entry.accessibilityLabel ?? entry.label}
            onPress={entry.onPress}
            style={[styles.row, { borderBottomColor: theme.border }]}
          >
            <Ionicons
              name={entry.icon}
              size={18}
              color={entry.destructive ? theme.danger : theme.textSecondary}
            />
            <Text style={[styles.label, { color }]}>{entry.label}</Text>
          </Pressable>
        );
      })}
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
  },
});
