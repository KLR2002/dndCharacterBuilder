import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { useRollLog } from "../../context/RollLogContext";
import { formatModifier } from "../../rules/abilities.ts";
import { pressRollBadge } from "../../rules/actionRolls.ts";
import type { ConditionMode } from "../../rules/conditionEffects.ts";
import type { D20Mode } from "../../rules/dice.ts";
import { badgeVariantColors, type BadgeVariant } from "../ui/Badge";
import { RollModeSheet } from "./RollModeSheet";

const NO_CONDITION_MODE: ConditionMode = { mode: "none", causes: [] };

const MODE_MARKER = { advantage: "arrow-up", disadvantage: "arrow-down" } as const;

export interface RollBadgeProps {
  /** The badge text, e.g. "+5 to hit" or "1d8 + 3 slashing". */
  label: string;
  /**
   * The d20 roll's source, e.g. "Longsword attack". With only `pool` set, the damage roll's source, e.g.
   * "Longsword damage".
   */
  source: string;
  /** The rolling character, named in the Roll Log heading. */
  characterName?: string;
  /** A d20 roll with this modifier (an attack, check, save or skill bonus). Tap rolls it with the Condition Mode. */
  modifier?: number;
  /**
   * The Condition Mode of this d20 roll, from the conditions module. Tap rolls with its mode and names its causes
   * on the roll card; the mode's arrow shows on the badge. Defaults to a plain roll.
   */
  conditionMode?: ConditionMode;
  /**
   * A damage pool like "1d8 + 3". Alone, tap rolls it. Together with `modifier`, the attack's result card
   * offers it as "Roll damage" ("Roll critical damage" after a natural 20).
   */
  pool?: string;
  /** The damage roll's source when it differs from `source`, e.g. "Longsword damage". */
  poolSource?: string;
  /**
   * The condition that makes this save fail without a Roll, such as "Stunned". The badge reads "Fails" in
   * place of its bonus, and a tap logs the failure with no dice. It has no roll sheet.
   */
  failure?: string;
  variant?: BadgeVariant;
  size?: "sm" | "md";
  testID?: string;
}

/**
 * A bonus or damage badge that rolls. Tap rolls at once with its Condition Mode; a long-press opens the roll
 * sheet (the shared Modal) with Disadvantage, Roll and Advantage. Holding is not reachable by keyboard or
 * screen reader, so the badge also exposes "Roll with advantage" and "Roll with disadvantage" as
 * accessibility actions (the default activate rolls), and on web the context-menu key on the focused badge
 * opens the same sheet (Enter already activates the badge's roll, so it is not the sheet's key). The badge
 * sizes to its content (a dice icon plus the label) and centres itself in its card; hitSlop keeps the
 * touch target at 48dp. Rolls publish through the Roll Log seam only and spend nothing.
 */
export function RollBadge({
  label,
  source,
  characterName,
  modifier,
  conditionMode = NO_CONDITION_MODE,
  pool,
  poolSource,
  failure,
  variant = "surface",
  size = "md",
  testID,
}: RollBadgeProps) {
  const { theme } = useAppTheme();
  const { rollAndPublish } = useRollLog();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [focused, setFocused] = useState(false);

  const isD20 = modifier !== undefined;
  // A failed save rolls nothing, so it has no sheet and no advantage or disadvantage to choose.
  const holdable = isD20 && failure === undefined;
  const marker = holdable && conditionMode.mode !== "none" ? MODE_MARKER[conditionMode.mode] : null;

  // The sheet and the accessibility actions roll exactly their mode with no cause; the tap rolls the Condition Mode.
  const rollWith = (mode: D20Mode, causes?: string[]) => {
    pressRollBadge({ modifier, pool, source, poolSource, characterName, causes, failure }, mode, rollAndPublish);
  };

  const onPress = (event?: { stopPropagation?: () => void }) => {
    // The badge sits inside a tappable row; the row's own tap must not also fire on web.
    event?.stopPropagation?.();
    rollWith(conditionMode.mode, conditionMode.causes);
  };

  const onAccessibilityAction = (event: { nativeEvent: { actionName: string } }) => {
    const action = event.nativeEvent.actionName;
    if (action === "Roll with advantage") rollWith("advantage");
    else if (action === "Roll with disadvantage") rollWith("disadvantage");
  };

  // Web keyboard path to the roll sheet: the context-menu key while the badge is focused.
  useEffect(() => {
    if (Platform.OS !== "web" || !focused || !holdable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ContextMenu") {
        event.preventDefault();
        setSheetOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [focused, holdable]);

  const { backgroundColor: bg, textColor, borderColor } = badgeVariantColors(theme, variant);

  const isSmall = size === "sm";

  // The accessible name carries the roll's source and value ("Roll Longsword attack, +5",
  // "Roll Longsword damage, 1d8 + 3"), so badges on the same screen stay distinguishable.
  const accessibleName =
    failure !== undefined
      ? `${source} fails, ${failure}`
      : isD20
        ? `Roll ${source}, ${formatModifier(modifier)}${marker ? `, ${conditionMode.mode}` : ""}`
        : `Roll ${poolSource ?? source}, ${pool ?? label}`;

  return (
    <>
      <Pressable
        testID={testID ?? "roll-badge"}
        accessibilityRole="button"
        accessibilityLabel={accessibleName}
        accessibilityActions={
          holdable
            ? [
                { name: "Roll with advantage", label: "Roll with advantage" },
                { name: "Roll with disadvantage", label: "Roll with disadvantage" },
              ]
            : undefined
        }
        onAccessibilityAction={holdable ? onAccessibilityAction : undefined}
        onPress={onPress}
        onLongPress={holdable ? () => setSheetOpen(true) : undefined}
        delayLongPress={350}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // The badge sizes to its content; the hitSlop keeps the touch target at 48dp.
        hitSlop={isSmall ? { top: 14, bottom: 14, left: 10, right: 10 } : { top: 10, bottom: 10, left: 10, right: 10 }}
        style={({ pressed }) => [
          styles.badge,
          {
            borderColor,
            backgroundColor: pressed ? theme.accentGlow : bg,
            paddingVertical: isSmall ? 2 : 6,
            paddingHorizontal: isSmall ? 8 : 12,
          },
        ]}>
        <Ionicons name="dice-outline" size={isSmall ? 13 : 15} color={textColor} />
        <Text
          style={[
            styles.label,
            { color: textColor, fontSize: isSmall ? 11 : 13 },
          ]}>
          {failure !== undefined ? "Fails" : label}
        </Text>
        {marker ? <Ionicons name={marker} size={isSmall ? 11 : 13} color={textColor} /> : null}
      </Pressable>
      {holdable ? (
        <RollModeSheet
          visible={sheetOpen}
          title={source}
          subtitle={`d20 ${formatModifier(modifier)}`}
          onClose={() => setSheetOpen(false)}
          onChoose={(mode) => {
            setSheetOpen(false);
            rollWith(mode);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 6,
    borderWidth: 1,
    // Centered in whatever holds it: a stat card (column) centers it like the card's other content, and
    // in a row it stays vertically centered instead of hugging the top.
    alignSelf: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  label: {
    fontWeight: "600",
    flexShrink: 1,
    fontVariant: ["tabular-nums"],
  },
});
