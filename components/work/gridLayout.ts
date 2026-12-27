/**
 * Where each project goes on the desktop grid.
 *
 * The order of WORK_ORDER in `projects.tsx` is the only input. The top row runs
 * 1 : φ : φ : 1, with the best two in the wide middle and the next two beside
 * them. Everything else follows in rows of six, from the middle outwards.
 *
 * Lines refer to the tracks in ProjectGrid.module.css, which carry both the
 * golden columns and the sixths.
 */
export interface Cell {
  gridColumn: string;
  gridRow: number;
  size: "large" | "medium" | "small";
}

const TOP: Cell[] = [
  { gridColumn: "3 / 5", gridRow: 1, size: "large" },
  { gridColumn: "5 / 7", gridRow: 1, size: "large" },
  { gridColumn: "1 / 3", gridRow: 1, size: "medium" },
  { gridColumn: "7 / 9", gridRow: 1, size: "medium" },
];
const SIXTHS_MIDDLE_OUT = ["4 / 5", "5 / 6", "2 / 4", "6 / 8", "1 / 2", "8 / 9"];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number): Cell {
  if (place < TOP.length) return TOP[place];
  const rest = place - TOP.length;
  return { gridColumn: SIXTHS_MIDDLE_OUT[rest % 6], gridRow: 2 + Math.floor(rest / 6), size: "small" };
}
