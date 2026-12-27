/**
 * Where each project goes on the desktop grid.
 *
 * The order of WORK_ORDER in `projects.tsx` is the only input. The grid fills
 * from the top row down, and each row from the middle outwards, so the best
 * work is big, central and first, and later projects join the sides and the
 * rows below.
 */
export interface Cell {
  /** 1-based, for `grid-row`. */
  row: number;
  /** 1-based line out of COLUMNS, for `grid-column`. */
  column: number;
  span: number;
  /** The top row stands upright; the rows below lie flat. */
  size: "large" | "medium" | "small";
}

/** Divides evenly into 2, 3 and 4, so every row ends flush. */
export const COLUMNS = 48;
const TOP_ROW = 4;

/** Four on top, then full rows of three or four with the fuller ones lowest. */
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

const spansFor = (row: number, count: number): number[] =>
  row === 0 && count === TOP_ROW ? [10, 14, 14, 10] : Array(count).fill(COLUMNS / count);

/** Places from the middle outwards: 1, 0, 2 for three and 1, 2, 0, 3 for four. */
function middleOut(count: number): number[] {
  const middle = (count - 1) / 2;
  return Array.from({ length: count }, (_, place) => place)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
}

/** One cell per project, in the same order as the projects. */
export function layOut(total: number): Cell[] {
  return rowSizes(total).flatMap((count, row) => {
    const spans = spansFor(row, count);
    return middleOut(count).map((place, order): Cell => ({
      row: row + 1,
      column: 1 + spans.slice(0, place).reduce((sum, span) => sum + span, 0),
      span: spans[place],
      size: row > 0 ? "small" : order < 2 ? "large" : "medium",
    }));
  });
}
