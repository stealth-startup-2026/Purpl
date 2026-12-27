/**
 * Where each project goes on the desktop grid, and how strongly it is tinted.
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

/** 1 is top centre, 2 the four boxes around it, 3 everything further out. */
export function tierFor(place: number): 1 | 2 | 3 {
  if (place < 2) return 1;
  return place < 6 ? 2 : 3;
}
