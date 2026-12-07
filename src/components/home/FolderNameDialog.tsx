import { useState } from "react";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { isSiblingNameTaken } from "../../rules/folderTree";
import { Folder } from "../../types/character";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

type FolderNameDialogProps = {
  visible: boolean;
  title: string;
  confirmLabel: string;
  /** The name the input starts with each time the dialog opens. */
  initialName: string;
  /** The folder the new or renamed folder sits in; null is the top level. */
  parentId: string | null;
  /** The folder being renamed: it never clashes with its own name. */
  excludeFolderId?: string | null;
  folders: Folder[];
  onConfirm: (name: string) => void;
  onClose: () => void;
};

export function FolderNameDialog({
  visible,
  title,
  confirmLabel,
  initialName,
  parentId,
  excludeFolderId,
  folders,
  onConfirm,
  onClose,
}: FolderNameDialogProps) {
  const { theme } = useAppTheme();
  const [name, setName] = useState(initialName);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setName(initialName);
  }

  const trimmed = name.trim();
  const taken = trimmed.length > 0 && isSiblingNameTaken(folders, parentId, trimmed, excludeFolderId ?? undefined);
  const canConfirm = trimmed.length > 0 && !taken;

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={title}
      hasUnsavedChanges={trimmed !== initialName.trim()}
      footer={
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            gap: 10,
          }}
        >
          <Button
            title="Cancel"
            variant="secondary"
            size="sm"
            onPress={onClose}
          />
          <Button
            title={confirmLabel}
            variant="primary"
            size="sm"
            disabled={!canConfirm}
            onPress={() => onConfirm(trimmed)}
          />
        </View>
      }
    >
      <TextInput
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.surfaceHighlight,
            borderColor: taken ? theme.danger : theme.border,
          },
        ]}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Curse of Strahd, One-Shots"
        placeholderTextColor={theme.textMuted}
        autoFocus
      />
      {taken ? (
        <Text style={[styles.takenText, { color: theme.danger }]}>
          A folder with this name is already here.
        </Text>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 44,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "android" ? 0 : 8,
    textAlignVertical: "center",
    includeFontPadding: false,
    fontSize: 14,
  },
  takenText: {
    fontSize: 12,
    marginTop: 8,
  },
});
