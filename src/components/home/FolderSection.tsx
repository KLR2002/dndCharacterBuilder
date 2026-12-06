import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { Character, Folder } from "../../types/character";
import { Badge } from "../ui/Badge";

type FolderSectionProps = {
  folder: Folder;
  characters: Character[];
  collapsed: boolean;
  grid: boolean;
  onToggle: () => void;
  onDelete: () => void;
  gridCards: (characters: Character[]) => ReactNode;
  listRows: (characters: Character[]) => ReactNode;
};

export function FolderSection({
  folder,
  characters,
  collapsed,
  grid,
  onToggle,
  onDelete,
  gridCards,
  listRows,
}: FolderSectionProps) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.folderSection}>
      {/* Folder Accordion Header: a pressable main region with the trash button as its sibling, so
          no touchable contains another; the trash is a 48dp target. */}
      <View
        style={[
          styles.folderHeader,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Toggle folder ${folder.name}`}
          onPress={onToggle}
          style={styles.folderHeaderMain}
        >
          <Ionicons
            name={collapsed ? "folder-outline" : "folder-open"}
            size={20}
            color={theme.accentHover}
          />
          <Text style={[styles.folderTitle, { color: theme.text }]}>
            {folder.name}
          </Text>
          <Badge
            label={`${characters.length}`}
            variant="secondary"
            size="sm"
          />

          <View style={{ flex: 1 }} />

          <Ionicons
            name={collapsed ? "chevron-down" : "chevron-up"}
            size={18}
            color={theme.textSecondary}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete folder ${folder.name}`}
          onPress={onDelete}
          style={styles.folderTrashBtn}
        >
          <Ionicons
            name="trash-outline"
            size={16}
            color={theme.textMuted}
          />
        </Pressable>
      </View>

      {/* Characters inside this folder */}
      {!collapsed && (
        <View style={[styles.folderContent, grid && styles.folderContentGrid]}>
          {characters.length === 0 ? (
            <Text
              style={[
                styles.folderEmptyText,
                { color: theme.textMuted },
              ]}
            >
              Folder is empty.
            </Text>
          ) : grid ? (
            gridCards(characters)
          ) : (
            listRows(characters)
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  folderSection: {
    marginBottom: 16,
  },
  folderHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
  },
  folderHeaderMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  folderTrashBtn: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  folderTitle: {
    fontSize: 14,
    fontWeight: "bold",
  },
  folderContent: {
    gap: 8,
    paddingLeft: 8,
  },
  // In the wide grid the cards start at the search bar's left edge, not indented under the folder header.
  folderContentGrid: {
    paddingLeft: 0,
  },
  folderEmptyText: {
    fontSize: 12,
    fontStyle: "italic",
    paddingVertical: 8,
    paddingLeft: 8,
  },
});
