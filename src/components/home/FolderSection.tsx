import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { Character, Folder } from "../../types/character";
import { Badge } from "../ui/Badge";
import { DraggableEntry } from "./DraggableEntry";
import type { ItemDrag } from "./useItemDrag";

// Width of one nesting step; the page passes the number of steps for each subfolder.
const FOLDER_INDENT_STEP = 12;

type FolderSectionProps = {
  folder: Folder;
  /** Characters directly in this folder. */
  characters: Character[];
  /** Characters in this folder and every folder below it: the header badge. */
  count: number;
  /** Rendered subfolder sections, shown before the characters. */
  subfolders: ReactNode[];
  /** Steps this section is indented inside its container. */
  indent: number;
  collapsed: boolean;
  grid: boolean;
  onToggle: () => void;
  onActions: () => void;
  gridCards: (characters: Character[]) => ReactNode;
  listRows: (characters: Character[]) => ReactNode;
  /** A dragged item is over this header. */
  dropHighlighted: boolean;
  registerHeader: (folderId: string, node: View | null) => void;
  drag: ItemDrag;
};

export function FolderSection({
  folder,
  characters,
  count,
  subfolders,
  indent,
  collapsed,
  grid,
  onToggle,
  onActions,
  gridCards,
  listRows,
  dropHighlighted,
  registerHeader,
  drag,
}: FolderSectionProps) {
  const { theme } = useAppTheme();

  // The copy drawn while the header is picked up: icon, name and badge only.
  const dragPreview = (
    <View style={[styles.folderHeader, styles.folderHeaderCopy, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Ionicons name={collapsed ? "folder-outline" : "folder-open"} size={20} color={theme.accentHover} />
      <Text style={[styles.folderTitle, { color: theme.text }]}>{folder.name}</Text>
      <Badge label={`${count}`} variant="secondary" size="sm" style={styles.folderBadge} />
    </View>
  );

  return (
    <View style={[styles.folderSection, { marginLeft: indent * FOLDER_INDENT_STEP }]}>
      {/* Folder Accordion Header: a pressable main region with the actions button as its sibling, so
          no touchable contains another; the actions button is a 48dp target. */}
      <View
        ref={node => registerHeader(folder.id, node)}
        testID={`folder-header-${folder.id}`}
        style={[
          styles.folderHeader,
          dropHighlighted
            ? { backgroundColor: theme.surfaceHighlight, borderColor: theme.accent }
            : { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <DraggableEntry item={{ kind: "folder", id: folder.id }} preview={dragPreview} drag={drag}>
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
              label={`${count}`}
              variant="secondary"
              size="sm"
              style={styles.folderBadge}
            />

            <View style={{ flex: 1 }} />

            <Ionicons
              name={collapsed ? "chevron-down" : "chevron-up"}
              size={18}
              color={theme.textSecondary}
            />
          </Pressable>
        </DraggableEntry>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Folder actions ${folder.name}`}
          onPress={onActions}
          style={styles.folderActionsBtn}
        >
          <Ionicons
            name="ellipsis-horizontal"
            size={18}
            color={theme.textMuted}
          />
        </Pressable>
      </View>

      {/* Subfolders, then the characters inside this folder */}
      {!collapsed && (
        <View style={[styles.folderContent, grid && styles.folderContentGrid]}>
          {subfolders}
          {characters.length > 0 && (grid ? gridCards(characters) : listRows(characters))}
          {characters.length === 0 && subfolders.length === 0 && (
            <Text
              style={[
                styles.folderEmptyText,
                { color: theme.textMuted },
              ]}
            >
              Folder is empty.
            </Text>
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
  folderHeaderCopy: {
    marginBottom: 0,
    alignSelf: "flex-start",
  },
  folderBadge: {
    alignSelf: "center",
  },
  folderActionsBtn: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  folderTitle: {
    flexShrink: 1,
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
