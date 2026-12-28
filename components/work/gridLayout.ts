/**
 * Where each project goes on the desktop grid, and how purple its border is on
 * the grid and in the list. The order of WORK_ORDER in `projects.tsx` is the only
 * input. The top row reads left to right; the rows under it fill from the middle
 * outwards.
 */
export interface Cell {
  gridColumn: number;
  gridRow: number;
}

const MIDDLE_OUT = [2, 3, 1, 4];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number): Cell {
  const column = place % 4;
  return { gridColumn: place < 4 ? column + 1 : MIDDLE_OUT[column], gridRow: 1 + Math.floor(place / 4) };
}

/** 1 is the four leading projects, 2 the three after them, 3 the rest. */
export function tierFor(place: number): 1 | 2 | 3 {
  if (place < 4) return 1;
  return place < 7 ? 2 : 3;
}
