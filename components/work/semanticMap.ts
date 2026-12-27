/**
 * The meaning behind the desktop project grid: where a project sits says what
 * it is.
 *
 * Direction is subject. Each area owns a side of the grid, so related work is
 * always next to each other. Distance from the centre is priority, taken from
 * WORK_ORDER in `projects.tsx`: the first two projects hold the middle, and
 * each area's strongest project sits closest to them.
 *
 * Projects start as loose points and are then snapped to cells, swapping pairs
 * while that brings them closer to where they belong. That is the idea in
 * ShuffleSnap (arxiv.org/abs/2612.06808) at a much smaller scale; the areas and
 * the pull towards the centre are ours.
 */
export type AreaId = "shelving" | "shops" | "volleyball" | "apps";
export type Ring = "core" | "inner" | "outer";

/** Which way each area lies from the centre. x runs right, y runs down. */
const DIRECTION: Record<AreaId, [number, number]> = {
  shelving: [-1, 0],
  shops: [-0.35, -1],
  volleyball: [1, -0.55],
  apps: [0, 1],
};

/** One area each. A project missing from here is treated as an app. */
const AREA_OF: Record<string, AreaId> = {
  maxe: "shelving",
  "maxe-visualiser": "shelving",
  "3d-configurator": "shelving",
  framed: "shelving",
  prosporter: "shops",
  "welcome-blossom": "shops",
  provolley: "volleyball",
  innerwest: "volleyball",
  volleytube: "volleyball",
};

export interface MapItem {
  id: string;
  area?: AreaId;
}
export const areaOf = (item: MapItem): AreaId => item.area ?? AREA_OF[item.id] ?? "apps";

interface Slot {
  /** 0 is the middle row; negative rows are above it. */
  row: number;
  column: number;
  at: [number, number];
}

/** Widths out of 48, so rows can break in different places. */
function widths(row: number, count: number): number[] {
  if (row === 0) return count === 4 ? [10, 14, 14, 10] : Array(count).fill(14);
  if (Math.abs(row) % 2 === 0) return Array(count).fill(12);
  return count === 3 ? [15, 18, 15] : Array(count).fill(16);
}

/** Rows of 4, then 3, then 4 outwards; the last pair shares what is left. */
function rowCounts(total: number): Map<number, number> {
  const rows = new Map([[0, Math.min(4, total)]]);
  let left = total - Math.min(4, total);
  for (let step = 1; left > 0; step++) {
    const size = step % 2 ? 3 : 4;
    const here = Math.min(left, size * 2);
    rows.set(step, Math.ceil(here / 2));
    if (here > 1) rows.set(-step, Math.floor(here / 2));
    left -= here;
  }
  return new Map([...rows].sort(([a], [b]) => a - b));
}

function slotsFor(total: number): Slot[] {
  return [...rowCounts(total)].flatMap(([row, count]) => {
    const cells = widths(row, count);
    let x = -cells.reduce((sum, width) => sum + width, 0) / 2;
    return cells.map((width, column) => {
      const at: [number, number] = [(x + width / 2) / 24, row * 0.9];
      x += width;
      return { row, column, at };
    });
  });
}

/** Decide who sits where. */
function seat(items: MapItem[]): Map<string, Slot> {
  const slots = slotsFor(items.length);
  const reach = (slot: Slot) => slot.at[0] ** 2 + slot.at[1] ** 2;
  const byReach = [...slots].sort((a, b) => reach(a) - reach(b));
  const seen: Partial<Record<AreaId, number>> = {};
  const edge = Math.max(1, Math.max(...slots.map((slot) => slot.row)) * 0.9);

  const points = items.map((item, rank) => {
    if (rank < 2) return { target: [rank ? 0.3 : -0.3, 0], pull: 50 };
    const area = areaOf(item);
    const nth = seen[area] ?? 0;
    seen[area] = nth + 1;
    const size = items.filter((other, index) => index > 1 && areaOf(other) === area).length;
    // An area's first project lands near the centre and its last at the edge.
    const distance = 0.8 + (size > 1 ? (nth / (size - 1)) * (edge + 0.15 - 0.8) : 0);
    const [x, y] = DIRECTION[area];
    // The grid grows down, not across, so a sideways area stops at the edge and
    // its pull towards the centre decides who gets the nearest cell.
    const across = Math.max(-0.8, Math.min(0.8, x * distance));
    return { target: [across, y * distance], pull: 0.6 * (1 - rank / items.length) };
  });
  const cost = (index: number, slot: Slot) => {
    const { target, pull } = points[index];
    return (target[0] - slot.at[0]) ** 2 + (target[1] - slot.at[1]) ** 2 + pull * reach(slot);
  };

  const seats = [...byReach];
  for (let moved = true, round = 0; moved && round < 100; round++) {
    moved = false;
    for (let a = 0; a < seats.length; a++) {
      for (let b = a + 1; b < seats.length; b++) {
        const now = cost(a, seats[a]) + cost(b, seats[b]);
        const swapped = cost(a, seats[b]) + cost(b, seats[a]);
        if (swapped < now - 1e-9) {
          [seats[a], seats[b]] = [seats[b], seats[a]];
          moved = true;
        }
      }
    }
  }
  return new Map(items.map((item, index) => [item.id, seats[index]]));
}

export interface Cell {
  left: number;
  top: number;
  width: number;
  height: number;
  ring: Ring;
}

/** Where every project goes, as percentages of the map. */
export function layOut(items: MapItem[]): Map<string, Cell> {
  const seats = seat(items);
  const rows = new Map<number, { item: MapItem; slot: Slot }[]>();
  for (const item of items) {
    const slot = seats.get(item.id)!;
    rows.set(slot.row, [...(rows.get(slot.row) ?? []), { item, slot }]);
  }
  const ordered = [...rows].sort(([a], [b]) => a - b);
  // More rows squeeze the middle one, so it takes a bigger share to stay ahead.
  const middleRow = ordered.length > 3 ? 2.6 : 2.05;
  const totalHeight = middleRow + ordered.length - 1;

  const result = new Map<string, Cell>();
  let top = 0;
  for (const [row, cells] of ordered) {
    cells.sort((a, b) => a.slot.column - b.slot.column);
    const spans = widths(row, cells.length);
    const height = ((row === 0 ? middleRow : 1) / totalHeight) * 100;
    let left = (48 - spans.reduce((sum, width) => sum + width, 0)) / 2;
    cells.forEach(({ item, slot }, index) => {
      const middle = Math.abs(slot.at[0]) < 0.5;
      const ring: Ring = row === 0 ? (middle ? "core" : "inner") : Math.abs(row) === 1 && middle ? "inner" : "outer";
      result.set(item.id, { left: (left / 48) * 100, top, width: (spans[index] / 48) * 100, height, ring });
      left += spans[index];
    });
    top += height;
  }
  return result;
}
