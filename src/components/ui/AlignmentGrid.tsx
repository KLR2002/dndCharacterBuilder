import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../../context/ThemeContext";
import { ALIGNMENT_GRID, alignmentAfterTap, selectedAlignment } from "../../rules/alignment";

export function AlignmentGrid({ value, onChange }: { value: string | undefined; onChange: (next: string) => void }) {
  const { theme } = useAppTheme();
  const selected = selectedAlignment(value);

  return (
    <View testID="alignment-grid" style={styles.root}>
      <View style={styles.grid}>
        {ALIGNMENT_GRID.map((row) => (
          <View key={row[0].name} style={styles.cellRow}>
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
                  <Text style={[styles.code, { color: isSelected ? theme.text : theme.textSecondary }]}>{cell.code}</Text>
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
  cellRow: {
    flexDirection: "row",
    gap: 4,
  },
  cell: {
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
