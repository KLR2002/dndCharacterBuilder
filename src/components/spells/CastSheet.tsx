import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAppTheme } from "../../context/ThemeContext";
import type { D20Mode } from "../../rules/dice";
import type { CastRollAlternative, CastSave, CastSlot } from "../../rules/spellCast";
import { CAST_MODE_ACTIONS, onCastModeAccessibilityAction, RollModeSheet } from "../dice/RollModeSheet";
import { Modal } from "../ui/Modal";
import { formatOrdinal } from "./spellFormat";

interface CastSheetProps {
  spellName: string;
  /** The slots the cast may spend, lowest first; empty for a free cast. */
  options: CastSlot[];
  /** The level a free cast is at. */
  castLevel: number;
  /** The alternative Rolls the cast chooses between, at the given level; empty when the spell has none. */
  alternativesAt: (castLevel: number) => CastRollAlternative[];
  save: CastSave | null;
  /** What the cast rolls at the given level, e.g. "+6 to hit · 5d6 fire"; empty when it rolls nothing. */
  rollsFor: (castLevel: number) => string;
  /** An attack spell: holding Cast offers Advantage or Disadvantage. */
  holdable: boolean;
  onCast: (option: CastSlot | null, mode?: D20Mode, alternative?: number) => void;
  onClose: () => void;
}

/** Picks the slot and the alternative Rolls a spell is cast with, lowest level first; `onCast` spends the slot. */
export const CastSheet: React.FC<CastSheetProps> = ({
  spellName,
  options,
  castLevel,
  alternativesAt,
  save,
  rollsFor,
  holdable,
  onCast,
  onClose,
}) => {
  const { theme } = useAppTheme();
  const [chosen, setChosen] = useState<CastSlot | null>(options[0] ?? null);
  const level = chosen?.level ?? castLevel;
  const alternatives = alternativesAt(level);
  const [alternative, setAlternative] = useState<number | undefined>(() => alternativesAt(level)[0]?.index);
  const [modeOpen, setModeOpen] = useState(false);
  const rolls = rollsFor(level);

  return (
    <>
    <Modal
      visible
      onClose={onClose}
      title={`Cast ${spellName}`}
      subtitle={save ? `DC ${save.dc} ${save.ability} save` : undefined}>
      {options.length > 1 &&
        options.map((option) => {
          const selected = chosen !== null && option.kind === chosen.kind && option.level === chosen.level;
          return (
            <ChoiceRow
              key={`${option.kind}_${option.level}`}
              selected={selected}
              title={`${formatOrdinal(option.level)} level`}
              detail={option.kind === "pact" ? "Pact slot" : "Spell slot"}
              onPress={() => setChosen(option)}
            />
          );
        })}

      {alternatives.map((choice) => (
        <ChoiceRow
          key={`alternative_${choice.index}`}
          selected={alternative === choice.index}
          title={choice.label}
          detail={choice.text}
          onPress={() => setAlternative(choice.index)}
        />
      ))}

      {rolls ? <Text style={[styles.rolls, { color: theme.textMuted }]}>{rolls}</Text> : null}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityActions={holdable ? CAST_MODE_ACTIONS.map(({ name }) => ({ name, label: name })) : undefined}
        onAccessibilityAction={holdable ? onCastModeAccessibilityAction((mode) => onCast(chosen, mode, alternative)) : undefined}
        onPress={() => onCast(chosen, undefined, alternative)}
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
          onCast(chosen, mode, alternative);
        }}
      />
    ) : null}
    </>
  );
};

interface ChoiceRowProps {
  selected: boolean;
  title: string;
  detail: string;
  onPress: () => void;
}

const ChoiceRow: React.FC<ChoiceRowProps> = ({ selected, title, detail, onPress }) => {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.option,
        {
          backgroundColor: selected ? theme.accentGlow : theme.surfaceHighlight,
          borderColor: selected ? theme.accentHover : theme.border,
        },
      ]}>
      <View style={styles.optionText}>
        <Text style={{ color: selected ? theme.accentHover : theme.text, fontWeight: "700" }}>{title}</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{detail}</Text>
      </View>
      <Ionicons
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={20}
        color={selected ? theme.accentHover : theme.textMuted}
      />
    </TouchableOpacity>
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
