// Column widths for a description table, from its text alone, so web and Android draw the same columns.
// Table text is 12 px. Bold headers run about 7.3 px a character, so 8 px per character keeps every word whole.

export const TABLE_CHAR_WIDTH = 8;
/** The horizontal padding of a cell: 8 px on each side. */
export const TABLE_CELL_PADDING = 16;
export const TABLE_COLUMN_MAX_WIDTH = 180;

/**
 * One width per column, shared by the header and every row. `available` is the width the cells may take together
 * (undefined before the table is measured). `fontScale` is the system font scale: character widths and the column
 * cap grow with it, the cell padding does not.
 *
 * - The natural width (the longest cell, capped at TABLE_COLUMN_MAX_WIDTH) is used when all columns fit. Spare width
 *   goes to the columns whose uncapped text is wider than their natural width, in proportion to that difference,
 *   and never past the uncapped width.
 * - Otherwise the minimum (the longest single word, so no word breaks) is used, with the spare width shared in
 *   proportion to natural minus minimum, when the minimums fit.
 * - Otherwise the minimums are used and the table scrolls sideways.
 */
export function tableColumnWidths(
  headers: string[],
  rows: string[][],
  available?: number,
  fontScale = 1,
): number[] {
  const charWidth = TABLE_CHAR_WIDTH * fontScale;
  const maxWidth = TABLE_COLUMN_MAX_WIDTH * fontScale;
  const longestWordWidth = (text: string) =>
    Math.max(0, ...text.split(/\s+/).map((word) => word.length)) * charWidth + TABLE_CELL_PADDING;
  const wholeTextWidth = (text: string) => text.length * charWidth + TABLE_CELL_PADDING;

  const count = Math.max(headers.length, ...rows.map((row) => row.length));
  const minimum: number[] = [];
  const natural: number[] = [];
  const uncapped: number[] = [];
  for (let column = 0; column < count; column++) {
    const texts = [headers[column], ...rows.map((row) => row[column])].map((text) => (text ?? "").trim());
    const min = Math.max(...texts.map(longestWordWidth));
    const whole = Math.max(...texts.map(wholeTextWidth));
    minimum.push(min);
    natural.push(Math.max(min, Math.min(maxWidth, whole)));
    uncapped.push(Math.max(min, whole));
  }

  const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);
  if (available === undefined) return natural;
  if (sum(natural) <= available) {
    const deficits = natural.map((width, column) => uncapped[column] - width);
    const totalDeficit = sum(deficits);
    if (totalDeficit === 0) return natural;
    const share = Math.min(available - sum(natural), totalDeficit);
    return natural.map((width, column) => width + Math.floor((share * deficits[column]) / totalDeficit));
  }

  const minimumTotal = sum(minimum);
  if (minimumTotal > available) return minimum;

  const spare = available - minimumTotal;
  const flexible = sum(natural) - minimumTotal;
  if (flexible === 0) return minimum;
  return minimum.map((min, column) => min + Math.floor((spare * (natural[column] - min)) / flexible));
}
