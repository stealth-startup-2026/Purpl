/**
 * Where each project goes on the desktop grid, and how purple its border is on
 * the grid and in the list. The order of WORK_ORDER in `projects.tsx` is the only
 * input. The top row reads left to right; the rows under it fill from the middle
 * outwards.
 */
export interface Cell {
  gridColumn: number | string;
  gridRow: number;
}

const MIDDLE_OUT = [2, 3, 1, 4];

/** The cell for the project at this place in the order, counting from 0. */
export function cellFor(place: number): Cell {
  const column = place % 4;
  return { gridColumn: place < 4 ? column + 1 : MIDDLE_OUT[column], gridRow: 1 + Math.floor(place / 4) };
}

/** Fourteen projects leave two for the last row, one either side of the visitor's own sheet. */
const sharesLastRow = (count: number) => count === 14;

/** The same, when the visitor's own sheet follows this many projects. */
export function cellBeforeYours(place: number, count: number): Cell {
  const cell = cellFor(place);
  return sharesLastRow(count) && place >= 12 ? { ...cell, gridColumn: place === 12 ? 1 : 4 } : cell;
}

/** The visitor's own sheet: two columns, in the middle of the last row. */
export function yoursCell(count: number): Cell {
  return { gridColumn: '2 / span 2', gridRow: Math.ceil(count / 4) + (sharesLastRow(count) ? 0 : 1) };
}

/** 1 is the four leading projects, 2 the five after them, 3 the rest. */
export function tierFor(place: number): 1 | 2 | 3 {
  if (place < 4) return 1;
  return place < 9 ? 2 : 3;
}

/**
 * As the folder opens, the visitor's own sheet starts as wide as the other cards
 * (`side` less at each end) and `below` shorter, then opens out to its two cells.
 * Its edges travel with it, on a line of its own (see YourCard.module.css).
 */
export function openOut(card: Element, side: number, below: number, timing: KeyframeAnimationOptions): Animation[] {
  return [
    card.animate([{ clipPath: `inset(-1px ${side}px ${below}px)` }, { clipPath: 'inset(-1px)' }], timing),
    card.animate(
      [{ opacity: 1, inset: `0 ${side}px ${below}px` }, { opacity: 1, inset: '0px' }],
      { ...timing, pseudoElement: '::before' },
    ),
  ];
}
