/**
 * Where each project goes on the desktop grid.
 *
 * The order of WORK_ORDER in `projects.tsx` is the only input. The best two
 * share the top row, then rows of four fill from the middle outwards, so later
 * projects join the sides and the rows below. Two halves over four quarters
 * keeps every vertical line in step.
 */
export interface Cell {
  /** 1-based, for `grid-row`. */
  row: number;
  /** 1-based line out of four, for `grid-column`. */
  column: number;
  span: 1 | 2;
}

const TOP_ROW = 2;
const MIDDLE_OUT = [2, 3, 1, 4];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number): Cell {
  if (place < TOP_ROW) return { row: 1, column: 1 + place * 2, span: 2 };
  const rest = place - TOP_ROW;
  return { row: 2 + Math.floor(rest / 4), column: MIDDLE_OUT[rest % 4], span: 1 };
}
