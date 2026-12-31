import type { CSSProperties } from 'react';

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

/** Fourteen projects leave two for the last row, on its left, and the visitor's own sheet after them. */
const sharesLastRow = (count: number) => count === 14;

/** The same, when the visitor's own sheet follows this many projects. */
export function cellBeforeYours(place: number, count: number): Cell {
  const cell = cellFor(place);
  return sharesLastRow(count) && place >= 12 ? { ...cell, gridColumn: place - 11 } : cell;
}

/** The visitor's own sheet: two columns, last of all. */
export function yoursCell(count: number): Cell {
  return { gridColumn: '3 / span 2', gridRow: Math.ceil(count / 4) + (sharesLastRow(count) ? 0 : 1) };
}

/** 1 is the four leading projects, 2 the five after them, 3 the rest. */
export function tierFor(place: number): 1 | 2 | 3 {
  if (place < 4) return 1;
  return place < 9 ? 2 : 3;
}

/** The card that leaves the folder first is the sheet that was sticking out of it, with the picture the clay had. */
export function sheetOf(job: string) {
  return { 'data-sheet': job === 'volleytube' ? 'tall' : 'wide', style: { '--sheet': `url(/projects/faces/${job}.webp)` } as CSSProperties };
}

/** Where the clay had another page than the job's own card, the card that comes out as the sheet keeps the clay's page. */
export const SHEET_PAGE: Record<string, string> = { prosporter: '/projects/prosporter/jerseys-page.webp' };

/** As the folder opens, the visitor's own sheet stays out of sight until the others have landed (`after`, in ms), and then comes up last. */
export function arriveLast(card: Element, after: number): Animation[] {
  return [card.animate(
    [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
    { delay: after, duration: 420, easing: 'cubic-bezier(.3,0,.15,1)', fill: 'backwards' },
  )];
}
