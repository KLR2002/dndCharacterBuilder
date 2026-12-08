export type AlignmentCell = { name: string; code: string };

// Rows Good, Neutral, Evil; columns Lawful, Neutral, Chaotic.
export const ALIGNMENT_GRID: AlignmentCell[][] = [
  [
    { name: "Lawful Good", code: "LG" },
    { name: "Neutral Good", code: "NG" },
    { name: "Chaotic Good", code: "CG" },
  ],
  [
    { name: "Lawful Neutral", code: "LN" },
    { name: "True Neutral", code: "N" },
    { name: "Chaotic Neutral", code: "CN" },
  ],
  [
    { name: "Lawful Evil", code: "LE" },
    { name: "Neutral Evil", code: "NE" },
    { name: "Chaotic Evil", code: "CE" },
  ],
];

const NAMES = new Set(ALIGNMENT_GRID.flat().map((cell) => cell.name));

// Stored text other than one of the nine names selects no cell, so a tap stores the tapped name.
export function alignmentAfterTap(stored: string, tapped: string): string {
  return stored === tapped ? "" : tapped;
}

export function selectedAlignment(stored: string | undefined): string | undefined {
  return stored !== undefined && NAMES.has(stored) ? stored : undefined;
}
