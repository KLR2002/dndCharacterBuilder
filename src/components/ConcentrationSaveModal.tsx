import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../context/ThemeContext";
import type { D20Mode } from "../rules/dice";
import { modeMarker } from "./dice/modeMarker";
import { RollModeSheet } from "./dice/RollModeSheet";
import { Button } from "./ui/Button";
import { Modal } from "./ui/Modal";

export interface ConcentrationSaveRequest {
  /** The concentrated spell, as concentrationLabel names it, e.g. "Concentration (Bless)". */
  label: string;
  dc: number;
  /** The Condition Mode of the Constitution save: what a plain press of Roll rolls with. */
  mode: D20Mode;
}

interface ConcentrationSaveModalProps {
  request: ConcentrationSaveRequest;
  /** Called with the sheet's mode, or with no mode for a plain press of Roll (the Condition Mode). */
  onRoll: (mode?: D20Mode) => void;
  onClose: () => void;
}

/** The owner mounts it only while a save is asked for. */
export const ConcentrationSaveModal: React.FC<ConcentrationSaveModalProps> = ({ request, onRoll, onClose }) => {
  const { theme } = useAppTheme();
  const [modeOpen, setModeOpen] = useState(false);

  return (
    <>
      <Modal visible onClose={onClose} title="Concentration Save" subtitle={`DC ${request.dc} Constitution save`}>
        <View style={styles.body}>
          <Text style={[styles.label, { color: theme.text }]}>{request.label}</Text>
          <Button
            title="Roll"
            size="lg"
            icon={modeMarker(request.mode)}
            accessibilityLabel={request.mode === "none" ? "Roll" : `Roll, ${request.mode}`}
            onPress={() => onRoll()}
            onLongPress={() => setModeOpen(true)}
            delayLongPress={350}
            style={styles.wide}
          />
        </View>
      </Modal>
      <RollModeSheet
        visible={modeOpen}
        title="Concentration Save"
        onClose={() => setModeOpen(false)}
        onChoose={(mode) => {
          setModeOpen(false);
          onRoll(mode);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  body: {
    gap: 12,
  },
  label: {
    fontSize: 16,
    fontWeight: "700",
  },
  wide: {
    width: "100%",
  },
});
