/**
 * Where each project goes on the desktop grid. The order of WORK_ORDER in
 * `projects.tsx` is the only input: best at the top and in the middle, the rest
 * out to the sides and down. Every box on a grid has the same proportions.
 *
 * "two-sizes": six columns. The best two are exactly double, in the middle of
 * the top, with the next four stacked beside them.
 * "one-size": four columns of identical boxes, so place alone shows priority.
 */
export type GridKind = "two-sizes" | "one-size";

export interface Cell {
  gridColumn: string;
  gridRow: string;
  size: "large" | "small";
}

const small = (column: number, row: number): Cell => ({ gridColumn: `${column}`, gridRow: `${row}`, size: "small" });

const TOP: Cell[] = [
  { gridColumn: "2 / span 2", gridRow: "1 / span 2", size: "large" },
  { gridColumn: "4 / span 2", gridRow: "1 / span 2", size: "large" },
  small(1, 1),
  small(6, 1),
  small(1, 2),
  small(6, 2),
];
const SIX = [3, 4, 2, 5, 1, 6];
const FOUR = [2, 3, 1, 4];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number, kind: GridKind): Cell {
  if (kind === "one-size") return small(FOUR[place % 4], 1 + Math.floor(place / 4));
  if (place < TOP.length) return TOP[place];
  const rest = place - TOP.length;
  return small(SIX[rest % 6], 3 + Math.floor(rest / 6));
}
