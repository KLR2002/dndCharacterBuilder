import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../context/ThemeContext";
import type { D20Mode } from "../rules/dice";
import { RollModeSheet } from "./dice/RollModeSheet";
import { Button } from "./ui/Button";
import { Modal } from "./ui/Modal";

export interface ConcentrationSaveRequest {
  /** The concentrated spell, as concentrationLabel names it, e.g. "Concentration (Bless)". */
  label: string;
  dc: number;
  /** The total of a failed save; null until the player rolls. */
  lostTotal: number | null;
}

interface ConcentrationSaveModalProps {
  request: ConcentrationSaveRequest;
  onRoll: (mode: D20Mode) => void;
  onKeep: () => void;
  onClose: () => void;
}

/**
 * The Concentration Save prompt: the DC and a Constitution save, then Keep once a failed save has ended the
 * concentration. The owner mounts it only while a save is asked for.
 */
export const ConcentrationSaveModal: React.FC<ConcentrationSaveModalProps> = ({ request, onRoll, onKeep, onClose }) => {
  const { theme } = useAppTheme();
  const [modeOpen, setModeOpen] = useState(false);

  return (
    <>
      <Modal visible onClose={onClose} title="Concentration Save" subtitle={`DC ${request.dc} Constitution save`}>
        <View style={styles.body}>
          <Text style={[styles.label, { color: theme.text }]}>{request.label}</Text>
          {request.lostTotal === null ? (
            <Button
              title="Roll"
              size="lg"
              onPress={() => onRoll("none")}
              onLongPress={() => setModeOpen(true)}
              delayLongPress={350}
              style={styles.wide}
            />
          ) : (
            <>
              <Text style={[styles.result, { color: theme.danger }]}>
                {request.lostTotal} against DC {request.dc}: concentration ends
              </Text>
              <Button title="Keep" variant="secondary" size="lg" onPress={onKeep} style={styles.wide} />
            </>
          )}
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
  result: {
    fontSize: 14,
    fontWeight: "600",
  },
  wide: {
    width: "100%",
  },
});
