import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAppTheme } from "../../context/ThemeContext";
import type { D20Mode } from "../../rules/dice";
import type { CastSave, CastSlot } from "../../rules/spellCast";
import { RollModeSheet } from "../dice/RollModeSheet";
import { Modal } from "../ui/Modal";
import { formatOrdinal } from "./spellFormat";

interface CastSheetProps {
  spellName: string;
  options: CastSlot[];
  save: CastSave | null;
  /** What the cast rolls at the given level, e.g. "+6 to hit · 5d6 fire"; empty when it rolls nothing. */
  rollsFor: (option: CastSlot) => string;
  /** An attack spell: holding Cast offers Advantage or Disadvantage. */
  holdable: boolean;
  onCast: (option: CastSlot, mode?: D20Mode) => void;
  onClose: () => void;
}

const CAST_MODE_ACTIONS: { name: string; mode: D20Mode }[] = [
  { name: "Cast with advantage", mode: "advantage" },
  { name: "Cast with disadvantage", mode: "disadvantage" },
];

/** Picks the slot a spell is cast with, lowest level first. Casting spends the chosen slot. */
export const CastSheet: React.FC<CastSheetProps> = ({ spellName, options, save, rollsFor, holdable, onCast, onClose }) => {
  const { theme } = useAppTheme();
  const [chosen, setChosen] = useState<CastSlot>(options[0]);
  const [modeOpen, setModeOpen] = useState(false);
  const rolls = rollsFor(chosen);

  const onCastAccessibilityAction = (event: { nativeEvent: { actionName: string } }) => {
    const picked = CAST_MODE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (picked) onCast(chosen, picked.mode);
  };

  return (
    <>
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

      {rolls ? <Text style={[styles.rolls, { color: theme.textMuted }]}>{rolls}</Text> : null}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityActions={holdable ? CAST_MODE_ACTIONS.map(({ name }) => ({ name, label: name })) : undefined}
        onAccessibilityAction={holdable ? onCastAccessibilityAction : undefined}
        onPress={() => onCast(chosen)}
        onLongPress={holdable ? () => setModeOpen(true) : undefined}
        delayLongPress={350}
        style={[styles.castButton, { backgroundColor: theme.accent }]}>
        <Text style={{ color: theme.accentText, fontWeight: "700" }}>Cast</Text>
      </TouchableOpacity>
    </Modal>
    {holdable ? (
      <RollModeSheet
        visible={modeOpen}
        title={`Cast ${spellName}`}
        onClose={() => setModeOpen(false)}
        onChoose={(mode) => {
          setModeOpen(false);
          onCast(chosen, mode);
        }}
      />
    ) : null}
    </>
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
  rolls: {
    fontSize: 12,
    marginBottom: 8,
  },
  castButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    marginTop: 4,
  },
});
