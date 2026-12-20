import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAppTheme } from "../../context/ThemeContext";
import type { CastSave, CastSlot } from "../../rules/spellCast";
import { Modal } from "../ui/Modal";
import { formatOrdinal } from "./spellFormat";

interface CastSheetProps {
  spellName: string;
  options: CastSlot[];
  save: CastSave | null;
  onCast: (option: CastSlot) => void;
  onClose: () => void;
}

/** Picks the slot a spell is cast with, lowest level first. Casting spends the chosen slot. */
export const CastSheet: React.FC<CastSheetProps> = ({ spellName, options, save, onCast, onClose }) => {
  const { theme } = useAppTheme();
  const [chosen, setChosen] = useState<CastSlot>(options[0]);

  return (
    <Modal
      visible
      onClose={onClose}
      title={`Cast ${spellName}`}
      subtitle={save ? `DC ${save.dc} ${save.ability} save` : undefined}>
      {options.map((option) => {
        const selected = option.kind === chosen.kind && option.level === chosen.level;
        return (
          <TouchableOpacity
            key={`${option.kind}_${option.level}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => setChosen(option)}
            style={[
              styles.option,
              {
                backgroundColor: selected ? theme.accentGlow : theme.surfaceHighlight,
                borderColor: selected ? theme.accentHover : theme.border,
              },
            ]}>
            <View style={styles.optionText}>
              <Text style={{ color: selected ? theme.accentHover : theme.text, fontWeight: "700" }}>
                {formatOrdinal(option.level)} level
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                {option.kind === "pact" ? "Pact slot" : "Spell slot"}
              </Text>
            </View>
            <Ionicons
              name={selected ? "radio-button-on" : "radio-button-off"}
              size={20}
              color={selected ? theme.accentHover : theme.textMuted}
            />
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => onCast(chosen)}
        style={[styles.castButton, { backgroundColor: theme.accent }]}>
        <Text style={{ color: theme.accentText, fontWeight: "700" }}>Cast</Text>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  option: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  optionText: {
    flex: 1,
    flexShrink: 1,
  },
  castButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    marginTop: 4,
  },
});
