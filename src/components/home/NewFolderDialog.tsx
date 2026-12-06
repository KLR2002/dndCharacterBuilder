import { Platform, StyleSheet, TextInput, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

type NewFolderDialogProps = {
  visible: boolean;
  name: string;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onCreate: () => void;
};

export function NewFolderDialog({
  visible,
  name,
  onNameChange,
  onClose,
  onCreate,
}: NewFolderDialogProps) {
  const { theme } = useAppTheme();

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title="Create New Folder"
      hasUnsavedChanges={name.trim().length > 0}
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
            title="Create Folder"
            variant="primary"
            size="sm"
            onPress={onCreate}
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
            borderColor: theme.border,
          },
        ]}
        value={name}
        onChangeText={onNameChange}
        placeholder="e.g. Curse of Strahd, One-Shots"
        placeholderTextColor={theme.textMuted}
        autoFocus
      />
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
});
