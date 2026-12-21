import React from "react";
import { View } from "react-native";
import type { D20Mode } from "../../rules/dice.ts";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

export const ROLL_MODE_CHOICES: { mode: D20Mode; label: string; primary?: boolean }[] = [
  { mode: "disadvantage", label: "Disadvantage" },
  { mode: "none", label: "Roll", primary: true },
  { mode: "advantage", label: "Advantage" },
];

export const CAST_MODE_ACTIONS: { name: string; mode: D20Mode }[] = [
  { name: "Cast with advantage", mode: "advantage" },
  { name: "Cast with disadvantage", mode: "disadvantage" },
];

export function onCastModeAccessibilityAction(onMode: (mode: D20Mode) => void) {
  return (event: { nativeEvent: { actionName: string } }) => {
    const chosen = CAST_MODE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (chosen) onMode(chosen.mode);
  };
}

interface RollModeSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** Called with the chosen mode; the caller closes the sheet and rolls. */
  onChoose: (mode: D20Mode) => void;
  onClose: () => void;
}

export function RollModeSheet({ visible, title, subtitle, onChoose, onClose }: RollModeSheetProps) {
  return (
    <Modal visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <View style={{ gap: 10 }}>
        {ROLL_MODE_CHOICES.map(({ mode, label, primary }) => (
          <Button
            key={mode}
            title={label}
            variant={primary ? "primary" : "secondary"}
            size="lg"
            onPress={() => onChoose(mode)}
            style={{ width: "100%" }}
          />
        ))}
      </View>
    </Modal>
  );
}
