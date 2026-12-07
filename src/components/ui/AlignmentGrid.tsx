import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { ALIGNMENT_GRID, alignmentAfterTap, selectedAlignment } from "../../rules/alignment";

const COLUMN_TITLES = ["Lawful", "Neutral", "Chaotic"];
const ROW_TITLES = ["Good", "Neutral", "Evil"];

export function AlignmentGrid({ value, onChange }: { value: string | undefined; onChange: (next: string) => void }) {
  const { theme } = useAppTheme();
  const selected = selectedAlignment(value);

  return (
    <View testID="alignment-grid" style={styles.root}>
      <View style={styles.grid}>
        <View style={styles.axisRow}>
          <View style={styles.rowTitleSlot} />
          {COLUMN_TITLES.map((title) => (
            <Text key={title} style={[styles.axisText, { color: theme.textMuted }]}>
              {title}
            </Text>
          ))}
        </View>
        {ALIGNMENT_GRID.map((row, r) => (
          <View key={ROW_TITLES[r]} style={styles.cellRow}>
            <Text style={[styles.rowTitle, { color: theme.textMuted }]}>{ROW_TITLES[r]}</Text>
            {row.map((cell) => {
              const isSelected = selected === cell.name;
              return (
                <Pressable
                  key={cell.name}
                  accessibilityRole="button"
                  accessibilityLabel={cell.name}
                  accessibilityState={{ selected: isSelected }}
                  aria-pressed={isSelected}
                  onPress={() => onChange(alignmentAfterTap(value ?? "", cell.name))}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: isSelected ? theme.accentGlow : theme.surfaceHighlight,
                      borderColor: isSelected ? theme.accentHover : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.code, { color: isSelected ? theme.text : theme.textSecondary }]}
                  >
                    {cell.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Text style={[styles.selectedName, { color: theme.text }]}>{selected ?? ""}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  grid: {
    gap: 4,
  },
  axisRow: {
    flexDirection: "row",
    gap: 4,
  },
  rowTitleSlot: {
    minWidth: 44,
  },
  axisText: {
    flex: 1,
    minWidth: 44,
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
    includeFontPadding: false,
  },
  cellRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  rowTitle: {
    minWidth: 44,
    fontSize: 11,
    fontWeight: "600",
    textAlign: "right",
    paddingRight: 2,
    includeFontPadding: false,
  },
  cell: {
    flex: 1,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  code: {
    fontSize: 14,
    fontWeight: "700",
    includeFontPadding: false,
  },
  selectedName: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: "600",
    includeFontPadding: false,
  },
});
