import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { formatModifier } from "../../rules/abilities";
import type { D20Mode } from "../../rules/dice";
import type { CastOffer } from "../../rules/spellCast";
import { RollModeSheet } from "../dice/RollModeSheet";

const CAST_MODE_ACTIONS: { name: string; mode: D20Mode }[] = [
  { name: "Cast with advantage", mode: "advantage" },
  { name: "Cast with disadvantage", mode: "disadvantage" },
];

interface CastButtonProps {
  name: string;
  cast: CastOffer;
  /** Whether the spell makes an attack roll, so a held Cast offers Advantage or Disadvantage when it casts at once. */
  attack: boolean;
  attackBonus: number;
  /** A tap casts with no advantage; a held Cast passes the chosen d20 mode. */
  onCast: (mode?: D20Mode) => void;
}

/**
 * The Cast button of a spell, greyed when its offer is blocked. An attack spell that casts at once takes a held
 * Cast for its d20 mode, or the accessibility actions for the same two modes.
 */
export const CastButton: React.FC<CastButtonProps> = ({ name, cast, attack, attackBonus, onCast }) => {
  const { theme } = useAppTheme();
  const [modeOpen, setModeOpen] = useState(false);
  const blocked = cast.state === "blocked";
  const holdable = attack && (cast.state === "free" || (cast.state === "spend" && cast.options.length === 1));

  const onCastAccessibilityAction = (event: { nativeEvent: { actionName: string } }) => {
    const chosen = CAST_MODE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (chosen) onCast(chosen.mode);
  };

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Cast ${name}`}
        accessibilityState={{ disabled: blocked }}
        accessibilityActions={holdable ? CAST_MODE_ACTIONS.map(({ name: actionName }) => ({ name: actionName, label: actionName })) : undefined}
        onAccessibilityAction={holdable ? onCastAccessibilityAction : undefined}
        disabled={blocked}
        onPress={(event?: { stopPropagation?: () => void }) => {
          // Inside a tappable row on the Actions tab, the row's own tap must not also open its detail on web.
          event?.stopPropagation?.();
          onCast();
        }}
        onLongPress={holdable ? () => setModeOpen(true) : undefined}
        delayLongPress={350}
        style={[styles.castButton, { borderColor: blocked ? theme.border : theme.accentBorder }]}>
        <Text style={{ color: blocked ? theme.textMuted : theme.accentHover, fontWeight: "700", fontSize: 13 }}>Cast</Text>
      </TouchableOpacity>
      {holdable && !blocked ? (
        <RollModeSheet
          visible={modeOpen}
          title={`Cast ${name}`}
          subtitle={`d20 ${formatModifier(attackBonus)}`}
          onClose={() => setModeOpen(false)}
          onChoose={(mode) => {
            setModeOpen(false);
            onCast(mode);
          }}
        />
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  castButton: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
  },
});
