/**
 * Where each project goes on the desktop grid.
 *
 * The order of WORK_ORDER in `projects.tsx` is the only input. The grid fills
 * from the top row down, and each row from the middle outwards, so the best
 * work is big, central and first, and later projects join the sides and the
 * rows below.
 */
export type Tier = "core" | "inner" | "outer";

export interface Cell {
  /** All four are percentages of the map. */
  left: number;
  top: number;
  width: number;
  height: number;
  tier: Tier;
}

const TOP_ROW = 4;

/** Four on top, then tidy rows of three or four with the fuller ones lowest. */
function rowSizes(total: number): number[] {
  const rest = total - TOP_ROW;
  if (rest <= 0) return [total];
  const rows = Math.ceil(rest / 3.5);
  const fuller = rest % rows;
  return [
    TOP_ROW,
    ...Array.from({ length: rows }, (_, row) => Math.floor(rest / rows) + (row >= rows - fuller ? 1 : 0)),
  ];
}

/** Widths out of 48. The middle of a row is wider wherever that fits. */
function widths(row: number, count: number): number[] {
  if (row === 0) return count === TOP_ROW ? [10, 14, 14, 10] : Array(count).fill(14);
  if (count === 3) return [15, 18, 15];
  return Array(count).fill(count === 4 ? 12 : 18);
}

/** Columns from the middle outwards: 1, 0, 2 for three and 1, 2, 0, 3 for four. */
function middleOut(count: number): number[] {
  const middle = (count - 1) / 2;
  return Array.from({ length: count }, (_, column) => column)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
}

export function layOut(ids: string[]): Map<string, Cell> {
  const rows = rowSizes(ids.length);
  // More rows squeeze the top one, so it takes a bigger share to stay ahead.
  const heights = rows.map((_, row) => (row === 0 ? (rows.length > 3 ? 2.6 : 2.05) : row === 1 ? 1.12 : 1));
  const total = heights.reduce((sum, height) => sum + height, 0);

  const cells = new Map<string, Cell>();
  let next = 0;
  let top = 0;
  rows.forEach((count, row) => {
    const spans = widths(row, count);
    const start = (48 - spans.reduce((sum, width) => sum + width, 0)) / 2;
    const height = (heights[row] / total) * 100;
    middleOut(count).forEach((column, place) => {
      const left = start + spans.slice(0, column).reduce((sum, width) => sum + width, 0);
      const tier: Tier = row === 0 ? (place < 2 ? "core" : "inner") : row === 1 && place === 0 ? "inner" : "outer";
      cells.set(ids[next++], { left: (left / 48) * 100, top, width: (spans[column] / 48) * 100, height, tier });
    });
    top += height;
  });
  return cells;
}
