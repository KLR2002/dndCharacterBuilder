// Column widths for a description table, from its text alone, so web and Android draw the same columns.
// Table text is 12 px. Bold headers run about 7.3 px a character, so 8 px per character keeps every word whole.

export const TABLE_CHAR_WIDTH = 8;
/** The horizontal padding of a cell: 8 px on each side. */
export const TABLE_CELL_PADDING = 16;
export const TABLE_COLUMN_MAX_WIDTH = 180;

function longestWordWidth(text: string): number {
  return Math.max(0, ...text.split(/\s+/).map((word) => word.length)) * TABLE_CHAR_WIDTH + TABLE_CELL_PADDING;
}

function wholeTextWidth(text: string): number {
  return text.length * TABLE_CHAR_WIDTH + TABLE_CELL_PADDING;
}

/**
 * One width per column, shared by the header and every row. `available` is the width the cells may take together
 * (undefined before the table is measured).
 *
 * - The natural width (the longest cell, capped at TABLE_COLUMN_MAX_WIDTH) is used when all columns fit.
 * - Otherwise the minimum (the longest single word, so no word breaks) is used, with the spare width shared in
 *   proportion to natural minus minimum, when the minimums fit.
 * - Otherwise the minimums are used and the table scrolls sideways.
 */
export function tableColumnWidths(headers: string[], rows: string[][], available?: number): number[] {
  const count = Math.max(headers.length, ...rows.map((row) => row.length));
  const minimum: number[] = [];
  const natural: number[] = [];
  for (let column = 0; column < count; column++) {
    const texts = [headers[column], ...rows.map((row) => row[column])].map((text) => (text ?? "").trim());
    const min = Math.max(...texts.map(longestWordWidth));
    const whole = Math.min(TABLE_COLUMN_MAX_WIDTH, Math.max(...texts.map(wholeTextWidth)));
    minimum.push(min);
    natural.push(Math.max(min, whole));
  }

  const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);
  if (available === undefined || sum(natural) <= available) return natural;
  const minimumTotal = sum(minimum);
  if (minimumTotal > available) return minimum;

  const spare = available - minimumTotal;
  const flexible = sum(natural) - minimumTotal;
  if (flexible === 0) return minimum;
  return minimum.map((min, column) => min + Math.floor((spare * (natural[column] - min)) / flexible));
}
