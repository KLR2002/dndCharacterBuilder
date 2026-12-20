import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAppTheme } from "../../context/ThemeContext";
import { formatModifier } from "../../rules/abilities";
import type { D20Mode } from "../../rules/dice";
import type { SpellPageRow } from "../../rules/spellPage";
import type { SpellData } from "../../types/dnd5e";
import { RollModeSheet } from "../dice/RollModeSheet";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

/** What a row's controls ask for. The Spells tab writes the character; the row only reports the tap. */
export interface SpellRowActions {
  onTogglePrepared: (row: SpellPageRow) => void;
  onShowSpell: (spell: SpellData | undefined) => void;
  onSwap: (row: SpellPageRow) => void;
  onReset: (row: SpellPageRow) => void;
  onForget: (row: SpellPageRow) => void;
  /** A tap casts with no advantage; a held Cast passes the chosen d20 mode for an attack spell. */
  onCast: (row: SpellPageRow, mode?: D20Mode) => void;
}

const CAST_MODE_ACTIONS: { name: string; mode: D20Mode }[] = [
  { name: "Cast with advantage", mode: "advantage" },
  { name: "Cast with disadvantage", mode: "disadvantage" },
];

interface SpellRowProps {
  row: SpellPageRow;
  isLast: boolean;
  actions: SpellRowActions;
}

/** One row of the Spell Page: the prepare control, the name and badges, the swap and reset, and forget. */
export const SpellRow: React.FC<SpellRowProps> = ({ row, isLast, actions }) => {
  const { theme } = useAppTheme();
  const [modeOpen, setModeOpen] = useState(false);
  // A held Cast offers the d20 mode for an attack spell that casts at once: no sheet opens in between.
  const holdable =
    row.castAttack &&
    (row.cast?.state === "free" || (row.cast?.state === "spend" && row.cast.options.length === 1));

  const onCastAccessibilityAction = (event: { nativeEvent: { actionName: string } }) => {
    const chosen = CAST_MODE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (chosen) actions.onCast(row, chosen.mode);
  };

  return (
    <View
      style={[
        styles.spellRow,
        {
          borderBottomColor: theme.border,
          borderBottomWidth: isLast ? 0 : 1,
        },
      ]}>
      {/* Prepared Checkbox (for non-cantrips) */}
      {row.prepare !== "none" ? (
        row.prepare === "locked" ? (
          <View style={styles.prepToggle}>
            <Ionicons name="lock-closed" size={16} color={theme.accentHover} />
          </View>
        ) : (
          <TouchableOpacity onPress={() => actions.onTogglePrepared(row)} style={styles.prepToggle}>
            <Ionicons
              name={row.prepared ? "radio-button-on" : "radio-button-off"}
              size={18}
              color={row.prepared ? theme.accentHover : theme.textMuted}
            />
          </TouchableOpacity>
        )
      ) : (
        <View style={{ width: 26 }} />
      )}

      {/* Spell Name & Info (opens detail modal) */}
      <TouchableOpacity onPress={() => actions.onShowSpell(row.details)} style={{ flex: 1, paddingVertical: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Text style={[styles.spellTitle, { color: theme.text }]}>{row.name}</Text>
          {row.badges.map((badge) => (
            <Badge key={badge.label} label={badge.label} variant={badge.tone} size="sm" />
          ))}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11 }}>{row.subtitle}</Text>
      </TouchableOpacity>

      {/* Cast: greyed out with the reason when no slot fits */}
      {row.cast && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Cast ${row.name}`}
          accessibilityState={{ disabled: row.cast.state === "blocked" }}
          accessibilityActions={holdable ? CAST_MODE_ACTIONS.map(({ name }) => ({ name, label: name })) : undefined}
          onAccessibilityAction={holdable ? onCastAccessibilityAction : undefined}
          disabled={row.cast.state === "blocked"}
          onPress={() => actions.onCast(row)}
          onLongPress={holdable ? () => setModeOpen(true) : undefined}
          delayLongPress={350}
          style={[
            styles.castButton,
            { borderColor: row.cast.state === "blocked" ? theme.border : theme.accentBorder },
          ]}>
          <Text
            style={{
              color: row.cast.state === "blocked" ? theme.textMuted : theme.accentHover,
              fontWeight: "700",
              fontSize: 13,
            }}>
            Cast
          </Text>
        </TouchableOpacity>
      )}
      {holdable && row.cast?.state !== "blocked" ? (
        <RollModeSheet
          visible={modeOpen}
          title={`Cast ${row.name}`}
          subtitle={`d20 ${formatModifier(row.castOwner.attackBonus)}`}
          onClose={() => setModeOpen(false)}
          onChoose={(mode) => {
            setModeOpen(false);
            actions.onCast(row, mode);
          }}
        />
      ) : null}

      {/* Swap Actions for Subclass-Granted Known Spells */}
      {row.swap && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {row.swap.canReset && (
            <Button title="Reset to Default" size="sm" variant="ghost" onPress={() => actions.onReset(row)} />
          )}
          <Button
            title="Swap"
            icon="swap-horizontal-outline"
            size="sm"
            variant="outline"
            onPress={() => actions.onSwap(row)}
          />
        </View>
      )}

      {/* Remove Spell */}
      {row.canForget && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Remove ${row.name}`}
          onPress={() => actions.onForget(row)}
          style={{ padding: 6, minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
        </TouchableOpacity>
      )}

      {row.cast?.state === "blocked" && (
        <Text style={{ width: "100%", paddingLeft: 36, paddingBottom: 4, color: theme.textMuted, fontSize: 11 }}>
          {row.cast.reason}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  spellRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
    flexWrap: "wrap",
  },
  prepToggle: {
    padding: 4,
  },
  castButton: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
  },
  spellTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
});
