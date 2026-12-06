import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { Character, Folder } from "../../types/character";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

type MoveCharacterDialogProps = {
  visible: boolean;
  character: Character | null;
  folders: Folder[];
  onClose: () => void;
  onMove: (folderId: string | null) => void;
};

export function MoveCharacterDialog({
  visible,
  character,
  folders,
  onClose,
  onMove,
}: MoveCharacterDialogProps) {
  const { theme } = useAppTheme();

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={
        character
          ? `Move ${character.name} to Folder`
          : "Move Character to Folder"
      }
      footer={
        <Button
          title="Cancel"
          variant="secondary"
          size="sm"
          onPress={onClose}
        />
      }
    >
      <TouchableOpacity
        onPress={() => onMove(null)}
        style={[styles.folderOptionRow, { borderBottomColor: theme.border }]}
      >
        <Ionicons
          name="albums-outline"
          size={18}
          color={theme.textSecondary}
        />
        <Text style={{ color: theme.text, fontSize: 14 }}>
          Uncategorized (No Folder)
        </Text>
      </TouchableOpacity>

      {folders.map((f) => (
        <TouchableOpacity
          key={f.id}
          onPress={() => onMove(f.id)}
          style={[
            styles.folderOptionRow,
            { borderBottomColor: theme.border },
          ]}
        >
          <Ionicons name="folder-outline" size={18} color={theme.accentHover} />
          <Text style={{ color: theme.text, fontSize: 14 }}>{f.name}</Text>
        </TouchableOpacity>
      ))}
    </Modal>
  );
}

const styles = StyleSheet.create({
  folderOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
});
