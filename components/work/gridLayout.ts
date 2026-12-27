/**
 * Where each project goes on the desktop grid, and how purple its border is.
 * The order of WORK_ORDER in `projects.tsx` is the only input: rows of four
 * identical boxes fill from the top, each from the middle outwards.
 */
export interface Cell {
  gridColumn: number;
  gridRow: number;
}

const MIDDLE_OUT = [2, 3, 1, 4];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number): Cell {
  return { gridColumn: MIDDLE_OUT[place % 4], gridRow: 1 + Math.floor(place / 4) };
}

/** 1 is top centre and the box under the first, 2 the boxes around them, 3 the rest. */
export function tierFor(place: number): 1 | 2 | 3 {
  if (place < 2 || place === 4) return 1;
  return place < 6 ? 2 : 3;
}
