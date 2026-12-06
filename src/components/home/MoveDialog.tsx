import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { effectiveFolderId, MAX_INDENT_LEVEL, moveTargets, type MoveItem } from "../../rules/folderTree";
import { Character, Folder } from "../../types/character";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

export type MoveSubject =
  | { kind: "character"; character: Character }
  | { kind: "folder"; folder: Folder };

type MoveDialogProps = {
  visible: boolean;
  subject: MoveSubject | null;
  folders: Folder[];
  onClose: () => void;
  onMove: (parentId: string | null) => void;
  onNewFolder: () => void;
};

const INDENT_STEP = 16;
const BASE_PADDING = 10;

export function MoveDialog({ visible, subject, folders, onClose, onMove, onNewFolder }: MoveDialogProps) {
  const { theme } = useAppTheme();

  const item: MoveItem | null =
    subject === null
      ? null
      : subject.kind === "character"
        ? { kind: "character", folderId: effectiveFolderId(folders, subject.character) }
        : { kind: "folder", id: subject.folder.id };
  const rows = item ? moveTargets(folders, item) : [];

  const title =
    subject?.kind === "folder"
      ? `Move folder ${subject.folder.name}`
      : subject?.kind === "character"
        ? `Move ${subject.character.name} to Folder`
        : "Move to Folder";

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        <Button
          title="Cancel"
          variant="secondary"
          size="sm"
          onPress={onClose}
        />
      }
    >
      {rows.map((row) => {
        const movable = row.state === "free";
        const indent = BASE_PADDING + Math.min(row.depth, MAX_INDENT_LEVEL) * INDENT_STEP;
        return (
          <Pressable
            key={row.id ?? "uncategorized"}
            accessibilityRole="button"
            accessibilityLabel={row.name}
            accessibilityState={{ disabled: !movable }}
            disabled={!movable}
            onPress={() => onMove(row.id)}
            style={[
              styles.row,
              { borderBottomColor: theme.border, paddingLeft: indent },
              row.state === "clash" && styles.clash,
            ]}
          >
            <Ionicons
              name={row.id === null ? "albums-outline" : "folder-outline"}
              size={18}
              color={row.id === null ? theme.textSecondary : theme.accentHover}
            />
            <Text style={[styles.label, { color: theme.text }]}>{row.name}</Text>
            {row.state === "current" ? (
              <Ionicons name="checkmark" size={18} color={theme.accentHover} />
            ) : null}
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New folder"
        onPress={onNewFolder}
        style={[styles.row, { borderBottomColor: theme.border, paddingLeft: BASE_PADDING }]}
      >
        <Ionicons name="add-circle-outline" size={18} color={theme.accentHover} />
        <Text style={[styles.label, { color: theme.text }]}>New folder</Text>
      </Pressable>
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
    paddingRight: BASE_PADDING,
    borderBottomWidth: 1,
  },
  label: {
    flex: 1,
    flexShrink: 1,
    fontSize: 14,
  },
  clash: {
    opacity: 0.4,
  },
});
