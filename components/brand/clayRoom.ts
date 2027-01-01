import * as THREE from 'three';
import type { Ramp } from '@/components/team/headKit';
import { GRAIN_GLSL, type Part, type Scenery, type Stage } from './clayKit';
import { Knock, SHAPES } from './clayShapes';

/*
 * The planner, as a pop-up book. The slab has the real picture on its cover. The
 * cover falls open and is the floor, and a shop stands up out of it: a wall with
 * a window, three bays of shelves, and three pieces that can be moved about.
 * Everything is in the model's own axes, as it is when the cover is open.
 */

const { smoothstep, clamp, euclideanModulo } = THREE.MathUtils;
const QUARTER = Math.PI / 2;

/** The top of the floor. */
const F = -0.505;
const FLOOR = { half: 0.952, long: 1.085, thick: 0.06, corner: 0.05, bevel: 0.014, rim: 0.024 };
const HINGE = F - FLOOR.thick / 2;
/** The grid: its near left corner, its squares, and how many of them. */
const GRID = { x: -0.86, z: 0.22, size: 0.28, across: 6, deep: 3 };
const WALL = { x: 0.9, thick: 0.05, from: 0.055, to: 1.065, high: 1.05, corner: 0.05, soft: 0.012 };
/** Four panes, from the back wall outwards and up. */
const PANES = { z0: 0.3, z1: 0.82, y0: -0.06, y1: 0.42, bar: 0.03 };
const LINING = { half: 0.935, tall: 0.51, thick: 0.012, front: 0.068 };
/** The way to the sun, through the window. */
const SUN = new THREE.Vector3(0.8, 0.5, -0.13).normalize();
/** The hollow a finger makes in a wall: how wide, and how deep it looks. */
const HOLLOW = { wide: 0.17, deep: 0.1 };
/** It turns about the middle of the room. */
const MIDDLE = new THREE.Vector3(0, -0.02, 0.5);

/** In seconds, from the moment the cover has the picture. */
const PLAN = {
  fall: 0.64, line: 0.24, lined: 0.66, stand: 0.44, stood: 0.86, light: 0.84, lit: 1.22, pose: 0.86,
  bay: 0.6, bayGap: 0.1, shelf: 0.8, shelfGap: 0.05, slide: 0.26, loose: 0.86, looseGap: 0.13, rise: 0.36,
  whole: 1.5, hint: 1.95, back: 2.35,
};
/** How long it takes to fold shut from there: for another word, and quicker in the show and under a scroll, which waits for it. */
const SHUT = 0.74, SHUT_SOON = 0.6;
/** How much of its way up a piece goes too far, before it drops onto its feet. */
const HOP = 0.05;
/** How high a piece is held, and how high it comes to meet a mouse. */
const HELD = 0.11, MET = 0.016;
/** How long its squares say no: twice, in this time. */
const NO = 0.5;
/** Until something has been moved the pieces take turns to hop to the next square and back, as the armchair did: the shelves first, then the table, then the rail. */
const IDLE = { every: 3.2, aside: 0.8, order: [0, 2, 1] };

const BAY = { x: [-0.56, -0.14, 0.28], z: LINING.front + 0.002, wide: 0.42 };
/** Dark, mid and light of each tone, in the order of `TONE`. */
const RAMPS: Ramp[] = [
  ['#3b1591', '#6d2fe6', '#9b69ff'], ['#a593b4', '#d8cbe3', '#ffffff'], ['#8a6fb0', '#c0a8de', '#e6d9f6'], ['#2a0c55', '#47208a', '#5a2fa5'],
  ['#5b34a8', '#9a72dc', '#c4a5f6'],
];
const TONE = { purple: 0, lilac: 1, stone: 2, panel: 3, mauve: 4 };
const GOODS = [TONE.purple, TONE.lilac, TONE.mauve, TONE.lilac, TONE.purple, TONE.stone];

/** What can be moved. `cells` is how many squares it takes, unturned; `half` its box from the middle, and `foot` its shadow's. */
const PIECES = [
  { name: 'shelves', cells: [2, 1], half: [0.265, 0.127], foot: [0.26, 0.125], high: 0.51, dark: 1 },
  { name: 'rail', cells: [2, 1], half: [0.24, 0.11], foot: [0.2, 0.05], high: 0.51, dark: 0.75 },
  { name: 'table', cells: [1, 1], half: [0.125, 0.125], foot: [0.1, 0.1], high: 0.27, dark: 0.85 },
] as const;
interface Spot { column: number; row: number; turn: number }
/** Where the visitor has put them. Kept while the page is open, and sent nowhere. */
const layout: Spot[] = [{ column: 3, row: 1, turn: 0 }, { column: 5, row: 1, turn: 1 }, { column: 0, row: 2, turn: 0 }];
/** The piece touched last, and whether any has been. Until then the shelves show that they can be moved. */
let active = 0, known = false;

const cellsOf = (piece: number, turn: number) => turn % 2 ? [PIECES[piece].cells[1], PIECES[piece].cells[0]] : PIECES[piece].cells;
const middleOf = (piece: number, { column, row, turn }: Spot) => {
  const [across, deep] = cellsOf(piece, turn);
  return { x: GRID.x + (column + across / 2) * GRID.size, z: GRID.z + (row + deep / 2) * GRID.size };
};
/** On the grid, and on nothing else. */
const fits = (piece: number, { column, row, turn }: Spot) => {
  const [across, deep] = cellsOf(piece, turn);
  if (column < 0 || row < 0 || column + across > GRID.across || row + deep > GRID.deep) return false;
  return layout.every((other, i) => {
    if (i === piece) return true;
    const [wide, long] = cellsOf(i, other.turn);
    return column >= other.column + wide || column + across <= other.column || row >= other.row + long || row + deep <= other.row;
  });
};
/** The free squares nearest to a place, no further than `within`. */
const nearest = (piece: number, x: number, z: number, turn: number, within = Infinity): Spot | null => {
  let best: Spot | null = null, least = within;
  for (let row = 0; row < GRID.deep; row++) for (let column = 0; column < GRID.across; column++) {
    const spot = { column, row, turn };
    if (!fits(piece, spot)) continue;
    const at = middleOf(piece, spot), far = Math.hypot(at.x - x, at.z - z);
    if (far < least) { least = far; best = spot; }
  }
  return best;
};

/** Kept inside the grid however it is turned, or a corner would swing through the wall or the bays. */
const within = (piece: number, x: number, z: number, turn: number) => {
  const { half: [w, d] } = PIECES[piece], c = Math.abs(Math.cos(turn * QUARTER)), s = Math.abs(Math.sin(turn * QUARTER)), wide = w * c + d * s, long = w * s + d * c;
  return { x: clamp(x, GRID.x + wide, GRID.x + GRID.across * GRID.size - wide), z: clamp(z, GRID.z + long, GRID.z + GRID.deep * GRID.size - long) };
};
/** How high the others are that this piece would stand in, here and turned like this. 0 if none. */
const inWay = (piece: number, x: number, z: number, turn: number) => layout.reduce((high, other, i) => {
  if (i === piece || PIECES[i].high <= high) return high;
  const at = middleOf(i, other), a = turn * QUARTER, b = other.turn * QUARTER, dx = at.x - x, dz = at.z - z, [w, d] = PIECES[piece].half, [w1, d1] = PIECES[i].half;
  // Two boxes are apart if they are along one of their four sides.
  const apart = [a, a + QUARTER, b, b + QUARTER].some(way => {
    const c = Math.cos(way), s = Math.sin(way), reach = (wide: number, long: number, own: number) => wide * Math.abs(Math.cos(way - own)) + long * Math.abs(Math.sin(way - own));
    return Math.abs(dx * c - dz * s) > reach(w, d, a) + reach(w1, d1, b) + 0.008;
  });
  return apart ? high : PIECES[i].high;
}, 0);

/** Cut blocks, gathered into one geometry. Every facet is flat, and is given its tone in the shader, so that stays right as a piece is turned. */
class Cut {
  private at: number[] = [];
  private normals: number[] = [];
  /** Which piece, which tone, and which shelf it slides out with (0 for what stands still). */
  private marks: number[] = [];
  /** How far it is under the shelf above, and over the one it stands on. */
  private edges: number[] = [];
  piece = 0;
  tone = 0;
  shelf = 0;
  /** The foot of the shelf above, and the top of the one below. */
  above = 9;
  below = -9;
  private facet(...points: (readonly [number, number, number])[]) {
    const [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let i = 1; i < points.length - 1; i++) for (const point of [a, points[i], points[i + 1]]) {
      this.at.push(...point);
      this.normals.push(n[0] / long, n[1] / long, n[2] / long);
      this.marks.push(this.piece, this.tone, this.shelf);
      this.edges.push(this.above - point[1], point[1] - this.below);
    }
  }
  /** The shade on a board round the foot of what stands on it: its corners, and for each how far it is from the middle of that foot, and half the foot. */
  private pools: { at: number[]; marks: number[]; off: number[] } = { at: [], marks: [], off: [] };
  /** The board that things are put on: its edges, left, right, back and front. */
  board: readonly [number, number, number, number] = [0, 0, 0, 0];
  pool(x: number, z: number, y: number, w: number, d: number, round = 0) {
    // It falls a little away from the window, and ends where the board does.
    const far = 0.034, [left, right, back, front] = this.board, mid = x - 0.004;
    const x0 = Math.max(mid - w - far, left), x1 = Math.min(mid + w + far, right), z0 = Math.max(z - d - far, back), z1 = Math.min(z + d + far, front);
    for (const [a, b] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
      this.pools.at.push(a, y + 0.0012, b);
      this.pools.marks.push(this.piece, round, this.shelf);
      this.pools.off.push(a - mid, b - z, w, d);
    }
  }
  /** Outlines of equal count, from the foot up. A foot that stands on something has no underside. */
  loft(rings: (readonly [number, number, number])[][], foot = false, top = true) {
    const count = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      this.facet(rings[r][i], rings[r + 1][i], rings[r + 1][j], rings[r][j]);
    }
    if (top) this.facet(...[...rings[rings.length - 1]].reverse());
    if (foot) this.facet(...rings[0]);
  }
  /** A block with its upright edges cut off: height, half its width, half its depth, and how much is cut. */
  block(x: number, z: number, profile: readonly (readonly [number, number, number, number])[], foot = false, top = true) {
    this.loft(profile.map(([y, w, d, c]) => ([[w, c - d], [w, d - c], [w - c, d], [c - w, d], [-w, d - c], [-w, c - d], [c - w, -d], [w - c, -d]] as const).map(([a, b]) => [x + a, y, z + b] as const)), foot, top);
  }
  /** The same with a cut round its top too. */
  box(x: number, z: number, y0: number, y1: number, w: number, d: number, c: number, under = false) {
    const lip = c * 0.8;
    this.block(x, z, [...(under ? [[y0, w - lip, d - lip, c]] as const : []), [y0 + (under ? lip : 0), w, d, c], [y1 - lip, w, d, c], [y1, w - lip, d - lip, c]], under);
  }
  /** Turned on a wheel: height and radius. */
  round(x: number, z: number, profile: readonly (readonly [number, number])[], sides = 8) {
    this.loft(profile.map(([y, r]) => Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] as const; })));
  }
  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('mark', new THREE.Float32BufferAttribute(this.marks, 3));
    geometry.setAttribute('edge', new THREE.Float32BufferAttribute(this.edges, 2));
    return geometry;
  }
  shade() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pools.at, 3));
    geometry.setAttribute('mark', new THREE.Float32BufferAttribute(this.pools.marks, 3));
    geometry.setAttribute('off', new THREE.Float32BufferAttribute(this.pools.off, 4));
    return geometry;
  }
}

/** The three bays and the three pieces that move, each with its foot at 0 and its middle at 0. */
function fixtures() {
  const cut = new Cut();
  let seed = 11;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Plain things on a shelf, with gaps: boxes, tins, bottles and folded piles. */
  const goods = (x0: number, x1: number, y: number, z: number, deep: number, tall: number) => {
    let last = -1;
    for (let x = x0 + 0.012 + chance() * 0.02; x < x1 - 0.05;) {
      const w = Math.min(0.05 + chance() * 0.04, x1 - x), h = tall * (0.5 + chance() * 0.45), what = chance(), mid = x + w / 2, half = w / 2;
      let tone = GOODS[Math.floor(chance() * GOODS.length)];
      if (tone === last) tone = GOODS[(GOODS.indexOf(tone) + 1) % GOODS.length];
      if (what > 0.14) {
        last = tone;
        cut.tone = tone;
        const round = what > 0.58 && what <= 0.84;
        if (round) cut.pool(mid, z, y, half * 0.8, half * 0.8, half * 0.8); else cut.pool(mid, z, y, half, deep);
        if (what > 0.84) for (let i = 0; i < 3; i++) {
          cut.tone = i === 1 ? (tone === TONE.lilac ? TONE.mauve : TONE.lilac) : tone;
          cut.box(mid + (i - 1) * 0.002, z, y + i * 0.021, y + i * 0.021 + 0.019, half + 0.004, deep * 0.9, 0.005);
        } else if (what > 0.7) cut.round(mid, z, [[y, half * 0.72], [y + h * 0.58, half * 0.72], [y + h * 0.78, half * 0.3], [y + h * 1.02, half * 0.3]]);
        else if (what > 0.58) cut.round(mid, z, [[y, half * 0.86], [y + h * 0.62, half * 0.86], [y + h * 0.68, half * 0.7]]);
        else cut.box(mid, z, y, y + h, half, deep, 0.006);
      }
      x += w + 0.012 + chance() * 0.012;
    }
  };

  // The bays, from their backs outwards.
  const SHELVES = [0.22, 0.41, 0.6], THICK = 0.02;
  BAY.x.forEach((_, bay) => {
    cut.piece = bay;
    cut.shelf = 0;
    [0, ...SHELVES].forEach((from, i) => {
      cut.tone = TONE.panel;
      cut.above = SHELVES[i] ?? 9;
      cut.below = from ? from + THICK : 0.05;
      const to = SHELVES[i] ?? 0.79;
      cut.block(0, 0.013, i === 3 ? [[from, 0.2, 0.012, 0.004], [to - 0.008, 0.2, 0.012, 0.004], [to, 0.192, 0.006, 0.002]] : [[from, 0.2, 0.012, 0.004], [to, 0.2, 0.012, 0.004]], false, i === 3);
    });
    cut.above = 9; cut.below = -9;
    cut.tone = TONE.purple;
    for (const side of [-1, 1]) cut.box(side * 0.2, 0.031, 0, 0.82, 0.0095, 0.031, 0.004);
    cut.tone = TONE.stone;
    cut.box(0, 0.086, 0, 0.05, 0.189, 0.074, 0.008);
    [0.05, ...SHELVES].forEach((y, i) => {
      const top = i ? y + THICK : y;
      cut.shelf = i + 1;
      if (i) {
        cut.above = SHELVES[i] ?? 9; cut.below = -9; cut.tone = TONE.lilac;
        cut.box(0, 0.082, y, top, 0.19, 0.064, 0.006, true);
      }
      cut.above = SHELVES[i] ?? 9; cut.below = top;
      cut.board = i ? [-0.184, 0.184, 0.026, 0.141] : [-0.183, 0.183, 0.026, 0.154];
      // The middle bay is not full: someone is still planning it.
      if (bay === 1 && i === 2) goods(-0.03, 0.18, top, 0.082, 0.036, 0.13);
      else goods(-0.182, 0.182, top, i ? 0.084 : 0.09, 0.038, i === 3 ? 0.15 : 0.145);
    });
  });

  // The shelves in the middle of the floor, the same from both sides.
  const LOW = [0.19, 0.33];
  cut.piece = 3;
  cut.shelf = 0;
  [0.04, ...LOW].forEach((from, i) => {
    cut.tone = TONE.panel; cut.above = LOW[i] ?? 9; cut.below = i ? from + 0.018 : 0.05;
    const to = LOW[i] ?? 0.492;
    cut.block(0, 0, i === 2 ? [[from, 0.25, 0.011, 0.004], [to - 0.006, 0.25, 0.011, 0.004], [to, 0.244, 0.005, 0.002]] : [[from, 0.25, 0.011, 0.004], [to, 0.25, 0.011, 0.004]], false, i === 2);
  });
  cut.above = 9; cut.below = -9;
  cut.tone = TONE.purple;
  for (const side of [-1, 1]) cut.box(side * 0.254, 0, 0, 0.512, 0.0105, 0.03, 0.004);
  cut.tone = TONE.stone;
  cut.box(0, 0, 0, 0.05, 0.243, 0.125, 0.008);
  for (const side of [1, -1]) [0.05, ...LOW].forEach((y, i) => {
    const top = i ? y + 0.018 : y;
    cut.shelf = i + 1;
    if (i) {
      cut.above = LOW[i] ?? 9; cut.below = -9; cut.tone = TONE.lilac;
      cut.box(0, side * 0.061, y, top, 0.243, 0.053, 0.006, true);
    }
    cut.above = LOW[i] ?? 9; cut.below = top;
    cut.board = side > 0 ? [-0.236, 0.236, 0.013, i ? 0.109 : 0.119] : [-0.236, 0.236, i ? -0.109 : -0.119, -0.013];
    // On top they stay under the board's edge, or those behind it peep over.
    goods(-0.235, 0.235, top, side * 0.066, 0.032, i === 2 ? 0.078 : 0.105);
  });

  // The rail, with what hangs on it.
  cut.piece = 4;
  cut.shelf = 0; cut.above = 9; cut.below = -9;
  cut.tone = TONE.purple;
  for (const side of [-1, 1]) {
    cut.box(side * 0.225, 0, 0, 0.02, 0.014, 0.11, 0.005);
    cut.round(side * 0.225, 0, [[0.018, 0.0105], [0.5, 0.0105], [0.51, 0.007]]);
  }
  const bar = (r: number, y: number) => cut.loft([[y - r, r * 0.41], [y - r * 0.41, r], [y + r * 0.41, r], [y + r, r * 0.41]].map(([h, d]) => [[0.236, h, -d], [0.236, h, d], [-0.236, h, d], [-0.236, h, -d]] as const), true);
  bar(0.0105, 0.485);
  for (let i = 0; i < 8; i++) {
    const x = -0.178 + i * 0.051, hem = 0.17 + [0, 0.035, 0.01, 0.05, 0.02, 0, 0.04, 0.015][i], wide = 0.079 - (i % 3) * 0.006;
    cut.tone = [TONE.lilac, TONE.purple, TONE.stone, TONE.lilac, TONE.purple, TONE.stone, TONE.lilac, TONE.purple][i];
    cut.block(x, 0, [[hem, 0.013, wide, 0.005], [hem + 0.012, 0.0145, wide + 0.003, 0.005], [0.405, 0.013, wide - 0.012, 0.005], [0.44, 0.0105, 0.05, 0.004], [0.455, 0.006, 0.018, 0.003]], true);
    cut.tone = TONE.purple;
    cut.block(x, 0, [[0.45, 0.003, 0.003, 0.001], [0.482, 0.003, 0.003, 0.001]]);
  }

  // The table.
  cut.piece = 5;
  for (const a of [-1, 1]) for (const b of [-1, 1]) cut.block(a * 0.098, b * 0.098, [[0, 0.009, 0.009, 0.003], [0.133, 0.0125, 0.0125, 0.004]], false, false);
  cut.box(0, 0, 0.108, 0.132, 0.106, 0.106, 0.004, true);
  cut.tone = TONE.lilac;
  cut.box(0, 0, 0.13, 0.158, 0.125, 0.125, 0.012, true);
  cut.below = 0.158;
  cut.board = [-0.115, 0.115, -0.115, 0.115];
  // They come up out of the top once it is there, or they would lie on the floor by themselves first.
  cut.shelf = 1;
  cut.pool(-0.05, -0.035, 0.158, 0.041, 0.041); cut.pool(0.05, 0.045, 0.158, 0.045, 0.036); cut.pool(0.06, -0.058, 0.158, 0.02, 0.02, 0.02);
  cut.tone = TONE.purple;
  cut.box(-0.05, -0.035, 0.158, 0.246, 0.041, 0.041, 0.007);
  for (let i = 0; i < 3; i++) { cut.tone = i === 1 ? TONE.purple : TONE.stone; cut.box(0.052 - i * 0.002, 0.045, 0.158 + i * 0.019, 0.175 + i * 0.019, 0.045, 0.036, 0.005); }
  cut.tone = TONE.lilac;
  cut.round(0.06, -0.058, [[0.158, 0.02], [0.2, 0.026], [0.222, 0.012], [0.25, 0.013]]);
  return { solid: cut.geometry(), shade: cut.shade() };
}

/** The outline's points all go up through these, from the underside to the top: how far in, and how high. */
function floorGeometry() {
  const { half, long, thick, corner, bevel: b } = FLOOR, STEPS = 5, count = (STEPS + 1) * 4;
  const at: number[] = [], normals: number[] = [], rims: number[] = [], index: number[] = [], low = F - thick;
  const rings = [[b, low, -QUARTER], [b * 0.3, low + b * 0.3, -Math.PI / 4], [0, low + b, 0], [0, F - b, 0], [b * 0.3, F - b * 0.3, Math.PI / 4], [b, F, QUARTER]];
  for (const [inset, y, lean] of rings) for (let i = 0; i < count; i++) {
    const quarter = Math.floor(i / (STEPS + 1)), angle = (quarter + (i % (STEPS + 1)) / STEPS) * QUARTER, x = Math.cos(angle), z = Math.sin(angle);
    const sx = quarter === 0 || quarter === 3 ? 1 : -1, sz = quarter < 2 ? 1 : -1;
    at.push(sx * (half - corner) + x * corner, y, long / 2 + sz * (long / 2 - corner) + z * corner);
    normals.push(x * Math.cos(lean), Math.sin(lean), z * Math.cos(lean));
    rims.push(x, z, inset);
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < count; i++) {
    const a = r * count + i, c = r * count + (i + 1) % count;
    index.push(a, a + count, c + count, a, c + count, c);
  }
  const top = (rings.length - 1) * count;
  for (let i = 1; i < count - 1; i++) index.push(top, top + i + 1, top + i, 0, i, i + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('rim', new THREE.Float32BufferAttribute(rims, 3));
  geometry.setIndex(index);
  return geometry;
}

/** The side wall, standing where it stands, with its window cut out. */
function wallGeometry() {
  const { x, thick, from, to, high, corner, soft } = WALL, { z0, z1, y0, y1, bar } = PANES, outline = new THREE.Shape();
  outline.moveTo(from, 0).lineTo(to, 0).lineTo(to, high - corner).quadraticCurveTo(to, high, to - corner, high).lineTo(from, high).closePath();
  const across = (z0 + z1) / 2, up = (y0 + y1) / 2 - F, half = bar / 2;
  for (const [a, b] of [[z0, across - half], [across + half, z1]]) for (const [c, d] of [[y0 - F, up - half], [up + half, y1 - F]])
    outline.holes.push(new THREE.Path().moveTo(a, c).lineTo(a, d).lineTo(b, d).lineTo(b, c).closePath() as THREE.Path);
  const wall = new THREE.ExtrudeGeometry(outline, { depth: thick - soft * 2, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 5 });
  return wall.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x + thick - soft, 0, 1, 0, F, 1, 0, 0, 0, 0, 0, 0, 1));
}
/** The studs on the back of the wall, as on a stage set. Their outside is at 0, and they go in. */
function studsGeometry() {
  const w = 0.86, h = 0.46, bar = 0.05, soft = 0.008, deep = 0.05, outline = new THREE.Shape();
  outline.moveTo(-w, -h).lineTo(w, -h).lineTo(w, h).lineTo(-w, h).closePath();
  const wide = (w * 2 - bar * 4) / 3;
  for (let i = 0; i < 3; i++) for (const [y0, y1] of [[-h + bar, -bar / 2], [bar / 2, h - bar]]) {
    const x0 = -w + bar + i * (wide + bar), x1 = x0 + wide;
    outline.holes.push(new THREE.Path().moveTo(x0, y0).lineTo(x0, y1).lineTo(x1, y1).lineTo(x1, y0).closePath() as THREE.Path);
  }
  return new THREE.ExtrudeGeometry(outline, { depth: deep, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2 }).translate(0, 0, soft);
}
/** The lighter clay on the back wall, with its front at 0. */
function liningGeometry() {
  const { half, tall, thick } = LINING, corner = 0.03, soft = 0.006, w = half, h = tall, outline = new THREE.Shape();
  outline.moveTo(corner - w, -h).lineTo(w - corner, -h).quadraticCurveTo(w, -h, w, corner - h).lineTo(w, h - corner).quadraticCurveTo(w, h, w - corner, h)
    .lineTo(corner - w, h).quadraticCurveTo(-w, h, -w, h - corner).lineTo(-w, corner - h).quadraticCurveTo(-w, -h, corner - w, -h);
  return new THREE.ExtrudeGeometry(outline, { depth: thick, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 4 }).translate(0, 0.02, -thick - soft);
}

const f = (value: number) => value.toFixed(4);
const v3 = (x: number, y: number, z: number) => `vec3(${f(x)}, ${f(y)}, ${f(z)})`;
const rgb = (hex: string) => { const { r, g, b } = new THREE.Color(hex); return v3(r, g, b); };
/** How much sun gets to a place: back along it to the window, and past the pieces that stand in its way. */
const SUN_GLSL = `
uniform vec4 spots[3];
uniform vec4 turns[3];
uniform float sunny;
const vec3 SUN = ${v3(SUN.x, SUN.y, SUN.z)};
float blocked(vec3 from, vec3 way, vec3 middle, vec3 half1) {
  vec3 a = (middle - half1 - from) / way, b = (middle + half1 - from) / way;
  vec3 low = min(a, b), high = max(a, b);
  // A ray that only clips a corner is half stopped, which softens the edge.
  return smoothstep(0.0, 0.018, min(min(high.x, high.y), high.z) - max(max(low.x, low.y), max(low.z, 0.006)));
}
// On the floor only the shelves' back and the table's top count, or the edge of their shadow is a row of small steps.
float sunAt(vec3 at, bool fine) {
  if (sunny <= 0.0) return 0.0;
  float far = (${f(WALL.x)} - at.x) / SUN.x;
  if (far <= 0.0) return 0.0;
  vec2 pane = (at + SUN * far).zy, middle = vec2(${f((PANES.z0 + PANES.z1) / 2)}, ${f((PANES.y0 + PANES.y1) / 2)}), half1 = vec2(${f((PANES.z1 - PANES.z0) / 2)}, ${f((PANES.y1 - PANES.y0) / 2)});
  float soft = 0.004 + 0.0075 * far;
  vec2 off = abs(pane - middle), in1 = (1.0 - smoothstep(half1 - soft, half1 + soft, off)) * smoothstep(${f(PANES.bar / 2)} - soft, ${f(PANES.bar / 2)} + soft, off);
  float light = in1.x * in1.y;
  if (light <= 0.001) return 0.0;
  float stopped = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 spot = spots[i], turn = turns[i];
    if (spot.w <= 0.01) continue;
    vec3 from = at - spot.xyz, way = SUN;
    from.xz = vec2(from.x * turn.x - from.z * turn.y, from.x * turn.y + from.z * turn.x);
    way.xz = vec2(way.x * turn.x - way.z * turn.y, way.x * turn.y + way.z * turn.x) + 0.00001;
    if (i == 0) {
      stopped = max(stopped, blocked(from, way, ${v3(0, 0.248, 0)}, ${v3(0.262, 0.248, 0.012)}));
      if (fine) {
        stopped = max(stopped, blocked(from, way, ${v3(0, 0.199, 0)}, ${v3(0.243, 0.01, 0.114)}));
        stopped = max(stopped, blocked(from, way, ${v3(0, 0.339, 0)}, ${v3(0.243, 0.01, 0.114)}));
        stopped = max(stopped, blocked(from, way, ${v3(0, 0.025, 0)}, ${v3(0.243, 0.025, 0.125)}));
      }
    } else if (i == 1) stopped = max(stopped, blocked(from, way, ${v3(0, 0.32, 0)}, ${v3(0.19, 0.13, 0.075)}));
    else {
      stopped = max(stopped, blocked(from, way, ${v3(0, 0.144, 0)}, ${v3(0.125, 0.014, 0.125)}));
      if (fine) stopped = max(stopped, blocked(from, way, ${v3(-0.05, 0.2, -0.035)}, ${v3(0.041, 0.044, 0.041)}));
    }
  }
  return light * sunny * (1.0 - 0.88 * stopped);
}
`;

export function room3d({ mesh, faceTexture, light }: Scenery): Part {
  const group = new THREE.Group(), base = mesh.material as THREE.MeshPhysicalMaterial;
  /** Where each piece that moves is and how far it is up, and the cosine and sine of its turn, how high it is held, and how dark it stands. */
  const spots = { value: PIECES.map(() => new THREE.Vector4()) }, turns = { value: PIECES.map(() => new THREE.Vector4()) }, sunny = { value: 0 };
  const cover = new THREE.Matrix4(), standing = new THREE.Matrix4(), lined = new THREE.Matrix4(), backed = new THREE.Matrix4(), step = new THREE.Matrix4();

  const onFloor = {
    spots, turns, sunny,
    picture: { value: null as THREE.Texture | null },
    pageLight: light,
    shown: { value: 0 },
    /** From just the size of the picture, flat on the slab, to its own size with its edges cut. */
    grown: { value: 0 },
    scored: { value: 0 },
    stood: { value: 0 },
    bays: { value: 0 },
    /** The squares under the piece that is held, and how far they are filled. */
    under: { value: new THREE.Vector4() },
    held: { value: 0 },
    /** It cannot go there: the filling goes out, and the edge is thicker. */
    no: { value: 0 },
    /** That piece itself: its middle, and half its size as it is turned. */
    piece: { value: new THREE.Vector4() },
  };
  const { width, height } = SHAPES.slab.picture, foot = [0.63, 0.082], bays = [(BAY.x[0] + BAY.x[2]) / 2, BAY.z + 0.08];
  const floorClay = base.clone();
  floorClay.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, onFloor);
    shader.vertexShader = `attribute vec3 rim;\nuniform float grown;\nvarying vec3 vClayPosition;\nvarying float vUp;\nvarying vec3 vUnder;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // By the hinge there is less to give, or the picture's foot would be cut.
        float inset = mix(position.z < ${f(FLOOR.long / 2)} ? 0.018 : 0.036, rim.z, grown), aside = mix(0.036, rim.z, grown);
        transformed.xz -= rim.xy * vec2(aside, inset);
        if (position.y < ${f(HINGE)}) transformed.y = mix(${f(F - FLOOR.thick)}, position.y, grown);
        vClayPosition = transformed;
        vUp = normal.y;
        vUnder = normalize(mat3(modelMatrix) * vec3(0.0, -1.0, 0.0));`);
    shader.fragmentShader = `uniform sampler2D picture;\nuniform vec3 pageLight;\nuniform float shown;\nuniform float scored;\nuniform float stood;\nuniform float bays;\nuniform vec4 under;\nuniform float held;\nuniform float no;\nuniform vec4 piece;\nvarying vec3 vClayPosition;\nvarying float vUp;\nvarying vec3 vUnder;\n${SUN_GLSL}
      float boxed(vec2 at, vec2 half1) { vec2 off = abs(at) - half1; return length(max(off, 0.0)) + min(max(off.x, off.y), 0.0); }
      float lineTo(vec2 at, vec2 from, vec2 to, float grown1) { vec2 way = to - from; float along = clamp(dot(at - from, way) / dot(way, way), 0.0, grown1); return length(at - from - way * along); }
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN_GLSL}`)
      .replace('#include <colorspace_fragment>', `
        vec2 on = vClayPosition.xz;
        float dot1 = max(max(fwidth(on.x), fwidth(on.y)), 0.0001);
        vec2 dots = max(fwidth(on), 0.0001);
        if (vUp > 0.0) {
          // The floor's own pale clay, inside a rim of the dark one.
          float inside = boxed(on - vec2(0.0, ${f(FLOOR.long / 2)}), vec2(${f(FLOOR.half - FLOOR.rim - 0.03)}, ${f(FLOOR.long / 2 - FLOOR.rim - 0.03)})) - 0.03;
          vec3 pale = ${rgb('#a78dcc')} * (1.0 + clayGrain * 0.16);
          // The grid runs out from the wall.
          vec2 grid = (on - vec2(${f(GRID.x)}, ${f(GRID.z)})) / ${f(GRID.size)}, near = abs(fract(grid + 0.5) - 0.5) * ${f(GRID.size)};
          vec2 past = abs(on - vec2(${f(GRID.x + GRID.across * GRID.size / 2)}, ${f(GRID.z + GRID.deep * GRID.size / 2)})) - vec2(${f(GRID.across * GRID.size / 2)}, ${f(GRID.deep * GRID.size / 2)});
          vec2 wide = max(vec2(0.0022), dots * 0.6);
          vec2 cut = (1.0 - smoothstep(wide - dots * 0.5, wide + dots * 0.5, near)) * step(past.x, wide.x) * step(past.y, wide.y);
          pale = mix(pale, vec3(0.78, 0.66, 0.92), max(cut.x, cut.y) * 0.62 * smoothstep(0.0, 0.05, scored - on.y));
          // Filled, under what is held.
          float fill = boxed(on - under.xy, under.zw - 0.03) - 0.03;
          pale = mix(pale, ${rgb('#5f25d4')}, (1.0 - smoothstep(-dot1, 0.0, fill)) * 0.78 * held * (1.0 - no));
          // Shade: under each piece, round it, along the bays and in the corners.
          float shade = 0.0;
          for (int i = 0; i < 3; i++) {
            vec4 spot = spots[i], turn = turns[i];
            vec2 to = on - spot.xz;
            vec2 soft1 = to - vec2(-0.045, 0.012) * (1.0 + turn.z * 14.0);
            to = vec2(to.x * turn.x - to.y * turn.y, to.x * turn.y + to.y * turn.x);
            soft1 = vec2(soft1.x * turn.x - soft1.y * turn.y, soft1.x * turn.y + soft1.y * turn.x);
            vec2 size = i == 0 ? vec2(${PIECES[0].foot.map(f).join(', ')}) : i == 1 ? vec2(${PIECES[1].foot.map(f).join(', ')}) : vec2(${PIECES[2].foot.map(f).join(', ')});
            float loose = 1.0 + turn.z * 22.0;
            // Close by, what stands on feet is dark round each foot, and not between them.
            float feet = i == 0 ? boxed(to, size) : i == 1 ? boxed(vec2(abs(to.x) - 0.225, to.y), vec2(0.014, 0.108)) : boxed(abs(to) - 0.098, vec2(0.009));
            float close1 = 0.86 * exp(-(i == 0 ? 25.0 : 34.0) / loose * max(feet, 0.0)) / loose, wide1 = 0.44 * turn.w * exp(-11.0 * max(boxed(soft1, size), 0.0)) / (1.0 + turn.z * 3.0);
            shade = 1.0 - (1.0 - shade) * (1.0 - max(close1, wide1) * clamp(spot.w, 0.0, 1.0));
          }
          float row = boxed(on - vec2(${f(bays[0])}, ${f(bays[1])}), vec2(${foot.map(f).join(', ')}));
          shade = 1.0 - (1.0 - shade) * (1.0 - bays * max(0.78 * exp(-26.0 * max(row, 0.0)), 0.3 * exp(-9.0 * max(row, 0.0))));
          shade = 1.0 - (1.0 - shade) * (1.0 - 0.42 * exp(-13.0 * max(on.y - 0.06, 0.0))) * (1.0 - 0.4 * stood * exp(-13.0 * max(${f(WALL.x)} - on.x, 0.0)));
          pale *= 1.0 - shade * vec3(0.78, 0.88, 0.58);
          pale = mix(pale, vec3(1.0, 0.89, 0.86), 0.84 * (1.0 - 0.75 * held * (1.0 - smoothstep(-dot1, 0.0, fill))) * sunAt(vec3(on.x, ${f(F)}, on.y), false));
          // The edge of those squares lies over every shadow, so the place is plain under what hangs above it.
          float edge1 = max(0.007, dot1) * (1.0 + 1.2 * no);
          pale = mix(pale, vec3(1.0, 0.97, 1.0), (1.0 - smoothstep(edge1 - dot1 * 0.5, edge1 + dot1 * 0.5, abs(fill + 0.004))) * held * 0.95);
          // A planner's measure lines, from what is held to both walls.
          float reach1 = smoothstep(0.0, 1.0, held), guide = 9.0;
          vec2 back1 = vec2(piece.x, piece.y - piece.w - 0.012), side1 = vec2(piece.x + piece.z + 0.012, piece.y), wall1 = vec2(piece.x, 0.085), wall2 = vec2(${f(WALL.x - 0.016)}, piece.y);
          guide = min(lineTo(on, back1, wall1, reach1), lineTo(on, side1, wall2, reach1));
          vec2 end1 = mix(back1, wall1, reach1), end2 = mix(side1, wall2, reach1), tick = vec2(0.022, 0.0);
          guide = min(guide, min(lineTo(on, end1 - tick, end1 + tick, 1.0), lineTo(on, end2 - tick.yx, end2 + tick.yx, 1.0)));
          guide = min(guide, min(lineTo(on, back1 - tick, back1 + tick, 1.0), lineTo(on, side1 - tick.yx, side1 + tick.yx, 1.0)));
          float line1 = max(0.0035, dot1 * 0.7);
          pale = mix(pale, ${rgb('#3f12a8')}, (1.0 - smoothstep(line1 - dot1 * 0.5, line1 + dot1 * 0.5, guide)) * min(held * 3.0, 1.0));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, pale, (1.0 - smoothstep(-dot1, dot1, inside)) * smoothstep(0.7, 0.95, vUp));
        }
        #include <colorspace_fragment>
        // The real picture, on the underside: the cover it was folded out of. As the clay's own, in clayShapes.ts.
        if (vUp < -0.5) {
          vec2 place = vec2(on.x, on.y + ${f(HINGE)}), half1 = vec2(${f(width / 2)}, ${f(height / 2)}), open1 = half1 * shown;
          float round1 = min(min(open1.x, open1.y), mix(0.22, ${f(SHAPES.slab.picture.corner)}, shown)), away1 = boxed(place, open1 - round1) - round1;
          float lit = 0.9 + 0.12 * max(dot(normalize(vUnder), normalize(pageLight)), 0.0);
          float speck = fract(sin(dot(floor(place * 460.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, texture2D(picture, place / half1 * 0.5 + 0.5).rgb * lit * (1.0 + speck * 0.015), (1.0 - smoothstep(-dot1, 0.0, away1)) * step(0.001, shown));
        }`);
  };
  floorClay.customProgramCacheKey = () => 'room3d-floor';

  /** Where a finger is on a wall and how deep it is in, and the way that wall faces. */
  const finger = { value: new THREE.Vector4() }, fingered = { value: new THREE.Vector3(0, 0, 1) };
  /** Both walls, in the folder's lighter clay. `inRoom` takes a point of it to where it stands. */
  const wallClay = (inRoom: THREE.Matrix4) => {
    const clay = base.clone();
    clay.color.set('#582b85');
    clay.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { inRoom: { value: inRoom }, finger, fingered, stood: onFloor.stood, bays: onFloor.bays });
      shader.vertexShader = `uniform mat4 inRoom;\nvarying vec3 vClayPosition;\nvarying vec3 vRoom;\nvarying vec3 vFaces;\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClayPosition = position;\nvRoom = (inRoom * vec4(position, 1.0)).xyz;\nvFaces = mat3(inRoom) * normal;');
      shader.fragmentShader = `uniform float stood;\nuniform float bays;\nuniform mat4 inRoom;\nuniform mat3 normalMatrix;\nuniform vec4 finger;\nuniform vec3 fingered;\nvarying vec3 vClayPosition;\nvarying vec3 vRoom;\nvarying vec3 vFaces;\n${shader.fragmentShader}`
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          // The hollow under a finger is only in how the light falls on it. Nothing moves, so nothing can come through the wall.
          if (finger.w > 0.0 && dot(vFaces, fingered) > 0.9) {
            vec3 from1 = vRoom - finger.xyz;
            from1 -= fingered * dot(from1, fingered);
            normal = normalize(normal - normalize(normalMatrix * (transpose(mat3(inRoom)) * from1) + 1e-6) * length(from1) * finger.w * exp(-dot(from1, from1) / ${f(HOLLOW.wide ** 2)}) * ${f(2 / HOLLOW.wide ** 2)});
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN_GLSL.replace('0.44', '0.25').replace('0.05 *', '0.028 *')}`)
        .replace('#include <colorspace_fragment>', `
          // Dark where the walls meet the floor and each other, and round the bays. Not on their outside.
          float room1 = max(smoothstep(0.4, 0.9, vFaces.z) * step(vRoom.x, ${f(WALL.x)}), smoothstep(0.4, 0.9, -vFaces.x) * step(${f(WALL.x - 0.02)}, vRoom.x));
          float corner1 = vFaces.z > 0.5 ? max(${f(WALL.x)} - vRoom.x, 0.0) : max(vRoom.z - ${f(LINING.front)}, 0.0);
          float dark1 = (1.0 - 0.5 * exp(-9.0 * max(vRoom.y - ${f(F)}, 0.0))) * (1.0 - 0.42 * stood * exp(-9.0 * corner1));
          vec2 off1 = abs(vRoom.xy - vec2(${f(bays[0])}, ${f(F + 0.4)})) - vec2(0.63, 0.41);
          if (vFaces.z > 0.5) dark1 *= 1.0 - 0.4 * bays * exp(-20.0 * length(max(off1, 0.0)));
          gl_FragColor.rgb *= mix(1.0, dark1 * mix(0.92, 1.16, smoothstep(-0.5, 0.55, vRoom.y)), room1);
          #include <colorspace_fragment>`);
    };
    clay.customProgramCacheKey = () => 'room3d-wall';
    return clay;
  };

  const onPieces = {
    spots, turns, sunny, cover: { value: cover },
    /** Where each of the six stands, and its turn. */
    at: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    /** How far it is up, how much wider it is, and how it leans. */
    grow: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 1, 0, 0)) },
    /** How far each of its shelves is out. */
    slid: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    ramps: { value: RAMPS.flatMap(ramp => ramp.map(hex => new THREE.Color(hex))) },
  };
  /** Where a point of a piece is in the room. */
  const PLACED = `
      attribute vec3 mark;
      uniform mat4 cover;
      uniform vec4 at[6];
      uniform vec4 grow[6];
      uniform vec4 slid[6];
      varying vec3 vRoom;
      vec3 placed(vec3 own) {
        int piece = int(mark.x + 0.5), shelf = int(mark.z + 0.5);
        vec4 spot = at[piece], up = grow[piece];
        if (shelf > 0) {
          if (piece == 5) own.y = 0.145 + (own.y - 0.145) * slid[5][0]; else own.z *= slid[piece][shelf - 1];
        }
        own *= vec3(up.y, up.x, up.y);
        float c = cos(spot.w), s = sin(spot.w);
        vec3 on = vec3(own.x * c + own.z * s, own.y, own.z * c - own.x * s);
        on.xz += up.zw * own.y;
        return on + spot.xyz;
      }`;
  /** They come up through the floor whole, as on a lift: what is still under it is not drawn. */
  const RISEN = `if (vRoom.y < ${f(F - 0.0004)}) discard;`;
  const pieceClay = new THREE.ShaderMaterial({
    uniforms: onPieces,
    vertexShader: `${PLACED}
      attribute vec2 edge;
      uniform vec3 ramps[${RAMPS.length * 3}];
      varying vec3 vTone;
      varying vec2 vEdge;
      varying float vSunny;
      varying vec3 vLocal;
      float eased(float from, float facing) { return smoothstep(from - 0.03, from + 0.03, facing); }
      void main() {
        int piece = int(mark.x + 0.5), ramp = int(mark.y + 0.5) * 3;
        vLocal = position;
        vec3 on = placed(position);
        float c = cos(at[piece].w), s = sin(at[piece].w);
        vec3 faces = vec3(normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s);
        vRoom = on;
        vEdge = edge;
        // The contact page's own light, in five steps. From high up, so that a top, a front and a side are three tones.
        float facing = dot(faces, normalize(vec3(-0.12, 0.83, 0.56)));
        vec3 dark = ramps[ramp], mid = ramps[ramp + 1], light = ramps[ramp + 2];
        vTone = mix(dark, mix(dark, mid, 0.45), eased(-0.2, facing));
        vTone = mix(vTone, mid, eased(0.18, facing));
        vTone = mix(vTone, mix(mid, light, 0.45), eased(0.52, facing));
        vTone = mix(vTone, light, eased(0.8, facing));
        // Still level with the floor, a white top would be a tile in it: it takes the floor's tone until it is clear.
        if (at[piece].y < ${f(F - 0.002)} && normal.y > 0.5) vTone = mix(mix(ramps[6], ramps[7], 0.4), vTone, smoothstep(0.02, 0.1, on.y - ${f(F)}));
        float toSun = dot(faces, ${v3(SUN.x, SUN.y, SUN.z)});
        vSunny = toSun > 0.02 ? 0.3 + 0.7 * toSun : 0.0;
        gl_Position = projectionMatrix * modelViewMatrix * cover * vec4(on, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vTone;
      varying vec3 vRoom;
      varying vec2 vEdge;
      varying float vSunny;
      varying vec3 vLocal;
      ${SUN_GLSL}
      void main() {
        ${RISEN}
        vec3 tone = vTone;
        // Under a shelf, at the foot of what stands on it, and at the foot of the whole.
        float shade = 0.42 * exp(-max(vEdge.x, 0.0) * 22.0);
        shade = 1.0 - (1.0 - shade) * (1.0 - 0.42 * exp(-max(vEdge.y, 0.0) * 40.0)) * (1.0 - 0.4 * exp(-max(vLocal.y, 0.0) * 16.0));
        tone *= 1.0 - shade * vec3(0.8, 0.9, 0.62);
        // The back of the room is further from the light.
        tone *= mix(vec3(0.84, 0.79, 0.92), vec3(0.96), smoothstep(0.05, 0.62, vRoom.z));
        vec3 cell = floor(vLocal * 460.0);
        tone *= 1.0 + (fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453) - 0.5) * mix(0.2, 0.1, smoothstep(0.1, 0.6, tone.g));
        if (vSunny > 0.0) tone += sunAt(vRoom, true) * vSunny * (0.3 + tone) * vec3(0.72, 0.56, 0.36);
        gl_FragColor = vec4(tone, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  /** The shade round the foot of each thing on a shelf. */
  const poolClay = new THREE.ShaderMaterial({
    uniforms: onPieces, transparent: true, depthWrite: false,
    vertexShader: `${PLACED}
      attribute vec4 off;
      varying vec4 vOff;
      varying float vRound;
      void main() { vOff = off; vRound = mark.y; vRoom = placed(position); gl_Position = projectionMatrix * modelViewMatrix * cover * vec4(vRoom, 1.0); }`,
    fragmentShader: `
      varying vec3 vRoom;
      varying vec4 vOff;
      varying float vRound;
      void main() {
        ${RISEN}
        vec2 past = abs(vOff.xy) - vOff.zw + vRound;
        float away = max(length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - vRound, 0.0);
        gl_FragColor = vec4(0.16, 0.05, 0.36, 0.7 * exp(-away * 95.0) * (1.0 - smoothstep(0.02, 0.034, away)) + 0.16 * (1.0 - smoothstep(0.0, 0.034, away)));
      }`,
  });

  const cuts = fixtures(), floor = new THREE.Mesh(floorGeometry(), floorClay), wall = new THREE.Mesh(wallGeometry(), wallClay(standing));
  const lining = new THREE.Mesh(liningGeometry(), wallClay(lined)), pieces = new THREE.Mesh(cuts.solid, pieceClay);
  const pools = new THREE.Mesh(cuts.shade, poolClay), studs = new THREE.Mesh(studsGeometry(), wallClay(backed));
  for (const part of [floor, wall, lining, pieces, pools, studs]) { part.matrixAutoUpdate = false; part.frustumCulled = false; }
  floor.matrix = cover; wall.matrix = standing; lining.matrix = lined; studs.matrix = backed;
  group.add(floor, wall, lining, pieces, pools, studs);

  interface Trip { x: number; z: number; turn: number; up: number; to: { x: number; z: number; turn: number }; high: number; end: number; rise: number; wait: number; go: number; time: number }
  const stage: Stage = { posed: 0, pivot: new THREE.Vector3(), dip: 0, lent: false };
  /** Its outermost corners: the back wall, the front of the floor, the side wall's top, and what may stand at the front on the left. */
  const corners = Array.from({ length: 8 }, () => new THREE.Vector3());

  /** Each has a little give, on its place, in its turn and as it is lifted. */
  const loose = PIECES.map(() => ({ x: new Knock(620, 38), z: new Knock(620, 38), turn: new Knock(620, 40), up: new Knock(620, 36), thud: new Knock(900, 26), shake: new Knock(700, 13), lean: new THREE.Vector2(), aloft: false,
    /** It cannot go this way, and has this much room that way and behind it. */
    way: { x: 1, z: 0, on: 0, back: 0 },
    /** On its way by itself, picked up and set down. */
    trip: null as Trip | null,
    /** Where the hand has been, round the others. */
    trail: [] as { x: number; z: number }[],
  }));
  /** The bays give as they land, too. */
  const landed = PIECES.length + BAY.x.length, thuds = BAY.x.map(() => new Knock(900, 26)), down1 = Array.from({ length: landed }, () => false);
  /** The visitor's hand: the piece it has, where it wants that, and where it took it. */
  let hand: { piece: number; x: number; z: number; dx: number; dz: number; y: number; moved: boolean; beside: { ray: THREE.Ray; active: number } | null } | null = null;
  /** What has the keys, once they have been used on a piece. The piece is held for as long as that has them. */
  let keys: Element | null = null;
  /** The piece whose squares are shown, and for how long they still say no. */
  let lit = 0, last = 0, no = 0;
  let over = -1, clock = 0, running = false, asked = 0, hinted = false, soon = false, hopper = 0;
  const settle = () => {
    loose.forEach((own, i) => {
      const to = middleOf(i, layout[i]);
      own.x.cut(to.x); own.z.cut(to.z); own.turn.cut(layout[i].turn);
      own.up.cut(); own.thud.cut(); own.shake.cut(); own.lean.set(0, 0); own.aloft = false; own.trip = null; own.trail.length = 0;
    });
    thuds.forEach(thud => thud.cut()); down1.fill(false);
    hand = keys = null; over = -1; clock = asked = no = 0; running = hinted = false;
  };
  settle();

  /** Comes up a little too far, slows, and drops back onto its feet. */
  const TOP = 0.66, rise = (from: number) => {
    const u = clamp((clock - from) / PLAN.rise, 0, 1);
    if (u >= TOP) { const drop = (u - TOP) / (1 - TOP); return 1 + HOP * (1 - drop * drop); }
    return (1 + HOP) * (1 - (1 - (u / TOP) ** 1.4) ** 2.2);
  };
  const eased = (from: number, to: number) => smoothstep(clock, from, to);

  const ray1 = new THREE.Ray(), box = new THREE.Box3(), hit = new THREE.Vector3(), axis = new THREE.Vector3(0, 1, 0);
  const meets = (ray: THREE.Ray, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
    return ray.intersectBox(box, hit) ? hit.distanceTo(ray.origin) : Infinity;
  };
  /** How far along the ray the first thing is that does not move. */
  const stopped = (ray: THREE.Ray) => Math.min(
    meets(ray, -0.95, 0.95, -0.55, 0.55, -0.06, LINING.front), meets(ray, WALL.x, 0.95, F, F + WALL.high, 0, WALL.to),
    meets(ray, -0.77, 0.49, F, F + 0.82, BAY.z, BAY.z + 0.16), meets(ray, -FLOOR.half, FLOOR.half, F - FLOOR.thick, F, 0, FLOOR.long));
  /** A finger that comes down on the inside of a wall that stands leaves its mark there, for as long as it pushes. */
  let marked = 0;
  const mark = (ray: THREE.Ray) => {
    marked = 0;
    if (!running || clock < PLAN.stood) return;
    const first = stopped(ray) + 0.001, back = meets(ray, -LINING.half, WALL.x, F, LINING.tall + 0.02, 0, LINING.front);
    if (back <= first) { if (hit.z < LINING.front - 0.001) return; fingered.value.set(0, 0, 1); }
    else if (ray.direction.x > 0 && meets(ray, WALL.x, 0.95, F, F + WALL.high, LINING.front, WALL.to) <= first && hit.x < WALL.x + 0.001) fingered.value.set(-1, 0, 0);
    else return;
    finger.value.set(hit.x, hit.y, hit.z, 0);
    // The side wall turns from the light, and a hollow as deep would be a dark spot there.
    marked = fingered.value.x ? 0.5 : 1;
  };
  /** The piece under the ray, and how high it was met. A finger is let off by a few hundredths. */
  const find = (ray: THREE.Ray, thumb: boolean) => {
    const wall1 = stopped(ray);
    for (const more of thumb ? [0, 0.05] : [0]) {
      let first = -1, least = wall1, y = F;
      loose.forEach((own, i) => {
        const { half: [w, d], high } = PIECES[i], angle = own.turn.value * QUARTER;
        ray1.copy(ray);
        ray1.origin.x -= own.x.value; ray1.origin.z -= own.z.value;
        ray1.origin.applyAxisAngle(axis, -angle); ray1.direction.applyAxisAngle(axis, -angle);
        // Over the table's top there is floor to be seen beside its goods.
        const top = i === 2 && !more ? 0.16 : high;
        const far = Math.min(meets(ray1, -w - more, w + more, F, F + top + more, -d - more, d + more), top < high ? meets(ray1, -0.095, 0.1, F + top, F + high, -0.085, 0.085) : Infinity);
        if (far < least) { least = far; first = i; y = hit.y; }
      });
      if (first >= 0) return { piece: first, near: more > 0, y: clamp(y, F, F + PIECES[first].high) };
    }
    return null;
  };
  /** Where the ray is at this height, or null where it does not come down to it. */
  const level = ({ origin, direction }: THREE.Ray, y: number) => {
    const far = (y - origin.y) / direction.y;
    return Math.abs(direction.y) < 0.03 || far <= 0 ? null : { x: origin.x + direction.x * far, z: origin.z + direction.z * far };
  };
  /** Kept on the grid, and pushed out of the others the shorter way, so it slides round them. */
  const clear = (piece: number, x: number, z: number, turn: number) => {
    const [across, deep] = cellsOf(piece, turn), w = across * GRID.size / 2, d = deep * GRID.size / 2;
    const inside = () => {
      x = clamp(x, GRID.x + w, GRID.x + GRID.across * GRID.size - w);
      z = clamp(z, GRID.z + d, GRID.z + GRID.deep * GRID.size - d);
    };
    inside();
    for (let round = 0; round < 3; round++) layout.forEach((other, i) => {
      if (i === piece) return;
      const [wide, long] = cellsOf(i, other.turn), at = middleOf(i, other);
      const px = w + wide * GRID.size / 2 - Math.abs(x - at.x), pz = d + long * GRID.size / 2 - Math.abs(z - at.z);
      // Its own squares are a little larger than it is, so it may brush past.
      if (px <= 0.001 || pz <= 0.001) return;
      if (px < pz) x += px * (x < at.x ? -1 : 1); else z += pz * (z < at.z ? -1 : 1);
      inside();
    });
    const touching = layout.some((other, i) => {
      if (i === piece) return false;
      const [wide, long] = cellsOf(i, other.turn), at = middleOf(i, other);
      return w + wide * GRID.size / 2 - Math.abs(x - at.x) > 0.005 && d + long * GRID.size / 2 - Math.abs(z - at.z) > 0.005;
    });
    return touching ? null : { x, z };
  };
  /** Where it is on its way: up, over and down. */
  const onWay = (piece: number, { x, z, turn, up: from, to, high, end, rise: long, wait, go }: Trip, time: number) => {
    const s = smoothstep(time, wait, wait + go), all = wait * 2 + go, down = clamp((time - all + long) / long, 0, 1);
    const angle = turn + (to.turn - turn) * s;
    return { ...within(piece, x + (to.x - x) * s, z + (to.z - z) * s, angle), turn: angle, up: Math.min(from + (high - from) * smoothstep(time, 0, long), end + (high - end) * (1 - down * down)) };
  };
  /** Sends a piece to where the layout has it. It is lifted over whatever stands between; `carried`, it is picked up in any case. */
  const send = (piece: number, carried = false) => {
    const own = loose[piece], { turn } = layout[piece], to = { ...middleOf(piece, layout[piece]), turn }, from = { x: own.x.value, z: own.z.value, turn: own.turn.value, up: Math.max(0, own.up.value) }, far = Math.hypot(to.x - from.x, to.z - from.z);
    const end = keys ? HELD : 0, trip: Trip = { ...from, to, high: 0, end, rise: 0, wait: 0, go: 0.2 + 0.2 * far + 0.08 * Math.abs(turn - from.turn), time: 0 };
    let over1 = 0;
    for (let i = 0; i <= 32; i++) { const at = within(piece, from.x + (to.x - from.x) * i / 32, from.z + (to.z - from.z) * i / 32, from.turn + (turn - from.turn) * i / 32); over1 = Math.max(over1, inWay(piece, at.x, at.z, from.turn + (turn - from.turn) * i / 32)); }
    own.trail.length = 0;
    lit = piece;
    if (!over1 && !carried && !own.trip) return;
    trip.high = Math.max(over1 && over1 + 0.03, HELD, from.up);
    trip.rise = 0.13 + 0.24 * trip.high;
    // It sets off as soon as it can without touching anything.
    for (let part = 0.3; part <= 1.01; part += 0.1) {
      trip.wait = trip.rise * part;
      const all = trip.wait * 2 + trip.go;
      let free = true;
      for (let i = 1; i < 60 && free; i++) { const at = onWay(piece, trip, all * i / 60), high = inWay(piece, at.x, at.z, at.turn); free = !high || at.up > high + 0.008; }
      if (free) break;
    }
    own.trip = trip;
  };
  /** It cannot go that way: it knocks against what is there, no further than there is room, and its squares say no. */
  const refuse = (piece: number, x = 1, z = 0) => {
    const own = loose[piece], at = middleOf(piece, layout[piece]), { turn } = layout[piece], room1 = (by: number) => {
      let far = 0;
      // Behind the grid are the bays.
      while (far < 0.056 && !inWay(piece, at.x + x * by * (far + 0.008), at.z + z * by * (far + 0.008), turn) && !(z * by < 0 && layout[piece].row === 0)) far += 0.008;
      return far;
    };
    own.way = { x, z, on: room1(1), back: room1(-1) };
    own.shake.cut(); own.shake.hit(2.2);
    lit = piece; no = NO;
  };
  const up = (piece: number) => clock >= PLAN.loose + PLAN.looseGap * piece + PLAN.rise * 0.8;
  /** The place on the grid that the ray meets first, if it does. */
  const floorAt = (ray: THREE.Ray) => {
    const at = ray.direction.y > -0.03 ? null : level(ray, F);
    if (!at || Math.hypot(at.x - ray.origin.x, F - ray.origin.y, at.z - ray.origin.z) > stopped(ray) + 0.02) return null;
    return at.x < GRID.x || at.z < GRID.z || at.x > GRID.x + GRID.across * GRID.size || at.z > GRID.z + GRID.deep * GRID.size ? null : at;
  };
  /** What was touched last goes to this place, once it stands. */
  const sendTo = ({ x, z }: { x: number; z: number }) => {
    if (!up(active)) return;
    const spot = nearest(active, x, z, layout[active].turn, GRID.size * 0.95);
    known = true;
    keys = null;
    if (spot) { layout[active] = spot; send(active, true); } else refuse(active);
  };
  /** A quarter turn, here or a square beside. If there is no room it shakes. */
  const turnIt = (piece: number) => {
    const { x, z } = middleOf(piece, layout[piece]), spot = nearest(piece, x, z, layout[piece].turn + 1, GRID.size * 1.05);
    if (spot) { layout[piece] = spot; loose[piece].up.hit(1.1); send(piece); } else refuse(piece);
    return Boolean(spot);
  };
  const FACING = ['front', 'right', 'back', 'left'], ROWS = ['back', 'middle', 'front'];
  const where = (piece: number) => `${PIECES[piece].name}, ${layout[piece].column + 1} across, ${ROWS[layout[piece].row]}`;

  return {
    group,
    corners,
    stage,
    reach: new THREE.Box3(new THREE.Vector3(-FLOOR.half, F - FLOOR.thick, 0), new THREE.Vector3(FLOOR.half, F + WALL.high, FLOOR.long)),
    get leave() { return running ? Math.max(0.12, (soon ? SHUT_SOON : SHUT) * Math.min(1, clock / PLAN.whole)) : 0.01; },
    update({ delta, pushed, cut, chosen, shown, front, scrolled }, time, away, again) {
      finger.value.w = pushed * HOLLOW.deep * marked;
      if (away >= 1) {
        settle();
        stage.posed = stage.dip = 0; stage.lent = false; stage.pivot.set(0, 0, 0);
        return;
      }
      if (!running && (cut || shown > 0.995 || (time > 0.35 && !faceTexture('planner')))) running = true;
      floor.visible = wall.visible = lining.visible = pieces.visible = pools.visible = studs.visible = stage.lent = running;
      if (cut) clock = 99;
      // Quicker in the opening show, which has two seconds for it, and when it is only back from the folder.
      else if (running && away <= 0) clock += delta * (again ? 1.3 : chosen ? 1 : 1.35);
      // Fixed as it starts to leave, or it would jump.
      if (away <= 0) soon = !chosen;
      if (scrolled > 0.005) soon = true;
      if (chosen && running) asked += delta;
      if (away > 0) hand = null;
      if (keys !== document.activeElement) keys = null;

      // The cover falls, and gives once as it lands.
      const fallen = clamp(clock / PLAN.fall, 0, 1), after = clock - PLAN.fall, shut = smoothstep(away, 0.5, 1);
      const bounce = after > 0 && after < 0.2 ? Math.sin(after / 0.2 * Math.PI) * 0.035 : 0;
      // Heavy: slow to start, and held back a little before the floor.
      const open = (fallen * fallen * (2 - fallen) * (1 - bounce)) * (1 - shut), angle = (1 - open) * QUARTER;
      cover.makeTranslation(0, HINGE, Math.max(front - FLOOR.thick / 2, 0) * (1 - open)).multiply(step.makeRotationX(-angle)).multiply(step.makeTranslation(0, -HINGE, 0));
      onFloor.grown.value = smoothstep(open, 0, 0.12);
      onFloor.picture.value = faceTexture('planner') ?? null;
      onFloor.shown.value = onFloor.picture.value ? smoothstep(shown, 0, 1) : 0;
      onFloor.scored.value = (FLOOR.long + 0.1) * clamp((clock - PLAN.line) / (PLAN.lined - PLAN.line), 0, 1);

      // The way it is held goes with the cover, and arrives a little after it.
      stage.posed = eased(0, PLAN.pose) * (1 - smoothstep(away, 0.3, 1));
      stage.pivot.copy(MIDDLE).multiplyScalar(stage.posed);
      stage.dip = after > 0 && !cut ? 0.02 * Math.sin(Math.min(1, after / 0.3) * Math.PI) * (1 - after / 0.3 > 0 ? 1 : 0) : 0;

      // The side wall lies flat on the floor, and stands up on its foot.
      const u = clamp((clock - PLAN.stand) / (PLAN.stood - PLAN.stand), 0, 1), stood = (u * u * (3 - 2 * u) + Math.sin(u * Math.PI) * u * u * 0.09) * (1 - smoothstep(away, 0.34, 0.74));
      standing.copy(cover).multiply(step.makeTranslation(WALL.x, F, 0)).multiply(step.makeRotationZ((1 - stood) * QUARTER)).multiply(step.makeTranslation(-WALL.x, -F, 0));
      wall.visible &&= open > 0.02;
      onFloor.stood.value = clamp(stood, 0, 1);
      sunny.value = eased(PLAN.light, PLAN.lit) * (1 - smoothstep(away, 0, 0.35));
      // It is inside the slab while that is shut.
      lined.makeTranslation(0, 0, 0.045 + (LINING.front - 0.045) * smoothstep(open, 0, 0.16));
      // The studs come out of its back as the side wall stands up.
      backed.makeTranslation(0, 0, -0.04 - 0.034 * clamp(stood, 0, 1));
      studs.visible &&= stood > 0.01;

      // The bays come up out of the floor one after another, and their shelves out of them.
      // Going, they sink into it again one after another, the last one first, before the wall lies down.
      const place = onPieces.at.value, grow = onPieces.grow.value, out = onPieces.slid.value;
      const lift = (i: number, from: number, high: number, sinks: number, thud: Knock) => {
        const came = rise(from), r = came * (1 - smoothstep(away, sinks, sinks + 0.34)), there = clock >= from + PLAN.rise;
        if (there && !down1[i] && !cut && away <= 0) thud.hit(1.7);
        down1[i] = there;
        const squash = clamp(thud.value, -0.08, 0.1);
        grow[i].x = 1 - squash; grow[i].y = 1 + squash * 0.4;
        place[i].y = F - (high + 0.02) * (1 - r);
        return r;
      };
      let bays1 = 0;
      BAY.x.forEach((x, i) => {
        place[i].set(x, F, BAY.z, 0);
        if (cut) thuds[i].cut(); else thuds[i].step(delta);
        bays1 += clamp(lift(i, PLAN.bay + i * PLAN.bayGap, 0.82, 0.3 - i * 0.05, thuds[i]), 0, 1) / 3;
        for (let shelf = 0; shelf < 4; shelf++) { const s = clamp((clock - PLAN.shelf - i * PLAN.bayGap - shelf * PLAN.shelfGap) / PLAN.slide, 0, 1) - 1; out[i].setComponent(shelf, 1 + s * s * s * (1 + s * 0.35) / 0.65); }
      });
      onFloor.bays.value = bays1;

      // Until something has been moved, the shelves slide through the light and back. Left alone after that, each piece in turn hops to the next square and back.
      const beat = Math.min(clock, asked) - PLAN.hint, round = Math.max(0, Math.floor(beat / IDLE.every));
      const hint = !known && !cut && !again && !hand && chosen && away <= 0 && beat > 0 && beat - round * IDLE.every < (round ? IDLE.aside : PLAN.back - PLAN.hint);
      if (hint && !hinted) hopper = IDLE.order[round % IDLE.order.length];
      if (hint !== hinted) { hinted = hint; if (!known && away <= 0) loose[hopper].up.hit(1.3); }
      PIECES.forEach((_, i) => {
        const own = loose[i], spot = layout[i], mine = hand?.piece === i && hand.moved ? hand : null;
        let to: { x: number; z: number } = mine ?? middleOf(i, spot);
        if (hint && i === hopper) {
          const aside = [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([across, deep]) => ({ ...spot, column: spot.column + across, row: spot.row + deep })).find(at => fits(i, at));
          if (aside) to = middleOf(i, aside);
        }
        // A quick hand is ahead of it, and it takes the same way round the others.
        if (own.trail.length) {
          const from = { x: own.x.value, z: own.z.value }, open1 = (at: { x: number; z: number }) => {
            const steps = Math.ceil(Math.hypot(at.x - from.x, at.z - from.z) / 0.03);
            for (let k = 1; k <= steps; k++) if (inWay(i, from.x + (at.x - from.x) * k / steps, from.z + (at.z - from.z) * k / steps, spot.turn)) return false;
            return true;
          };
          let next = own.trail.length - 1;
          while (next > 0 && !open1(own.trail[next])) next--;
          to = own.trail[next];
          own.trail.splice(0, next);
          if (own.trail.length === 1 && (mine || Math.hypot(to.x - from.x, to.z - from.z) < 0.01)) own.trail.length = 0;
        }
        const kept = keys && i === active;
        const x = own.x.value, z = own.z.value;
        if (cut) { own.x.cut(to.x); own.z.cut(to.z); own.turn.cut(spot.turn); own.up.cut(hand?.piece === i || kept ? HELD : 0); own.thud.cut(); own.shake.cut(); own.trip = null; own.trail.length = 0; }
        else if (own.trip) {
          const { trip } = own, at = onWay(i, trip, trip.time += delta);
          own.x.cut(at.x); own.z.cut(at.z); own.turn.cut(at.turn); own.up.cut(at.up); own.thud.step(delta); own.shake.step(delta);
          if (trip.time >= trip.wait * 2 + trip.go) { own.trip = null; own.aloft = false; if (!trip.end) own.thud.hit(1.9); }
        } else {
          own.x.step(delta, to.x); own.z.step(delta, to.z); own.turn.step(delta, spot.turn); own.thud.step(delta); own.shake.step(delta);
          own.up.step(delta, hand?.piece === i || kept ? HELD : over === i ? MET : 0);
          // Let go from high enough, it lands.
          if (own.up.value > MET * 1.5) own.aloft = true;
          else if (own.aloft && own.up.value <= 0.003 && hand?.piece !== i) { own.aloft = false; own.thud.hit(1.9); }
        }
        // It hangs back as it is pulled along.
        const lag = 1 - Math.exp(-delta * 16), pull = (now: number, was: number) => cut || !delta ? 0 : clamp((was - now) / delta * 0.07, -0.13, 0.13);
        own.lean.x += (pull(own.x.value, x) - own.lean.x) * lag; own.lean.y += (pull(own.z.value, z) - own.lean.y) * lag;
        const r = lift(3 + i, PLAN.loose + i * PLAN.looseGap, PIECES[i].high, 0.16 - i * 0.08, own.thud), high = Math.max(0, own.up.value), angle1 = own.turn.value * QUARTER;
        const at = within(i, own.x.value, own.z.value, own.turn.value), shake = clamp(own.shake.value, -own.way.back, own.way.on);
        place[3 + i].set(at.x + shake * own.way.x, place[3 + i].y + high, at.z + shake * own.way.z, angle1);
        const g = grow[3 + i];
        g.z = own.lean.x; g.w = own.lean.y;
        for (let shelf = 0; shelf < 4; shelf++) { const s = clamp((clock - PLAN.loose - i * PLAN.looseGap - 0.2 - shelf * PLAN.shelfGap) / PLAN.slide, 0, 1) - 1; out[3 + i].setComponent(shelf, (1 + s * s * s) * (i === 2 ? 1 - smoothstep(away, 0, 0.12) : 1)); }
        spots.value[i].set(place[3 + i].x, place[3 + i].y, place[3 + i].z, clamp(r, 0, 1));
        turns.value[i].set(Math.cos(angle1), Math.sin(angle1), Math.min(high, 0.2) + Math.max(0, r - 1) * 0.4, PIECES[i].dark);
      });

      // The squares it would go to, and the lines from it to the walls.
      if (hand) lit = hand.piece; else if (keys) lit = active;
      no = Math.max(0, no - delta);
      onFloor.no.value = !no ? 0 : cut ? 1 : Math.sin(no / NO * Math.PI * 2) ** 2;
      // Those of another piece come up in their own place.
      const other = lit !== last;
      last = lit;
      const shows = hand?.moved || keys || no || loose[lit].trip ? 1 : 0, held = cut ? shows : clamp((other ? 0 : onFloor.held.value) + (shows ? delta / 0.12 : -delta / 0.15), 0, 1);
      onFloor.held.value = held * (1 - away);
      const spot = layout[lit], [across, deep] = cellsOf(lit, spot.turn), centre = middleOf(lit, spot), own = loose[lit], [w, d] = PIECES[lit].half, side = Math.abs(Math.cos(own.turn.value * QUARTER));
      const sized = onFloor.under.value, keep = held <= 0 || other || cut ? 1 : 1 - Math.exp(-delta * 26);
      sized.x += (centre.x - sized.x) * keep; sized.y += (centre.z - sized.y) * keep;
      sized.z += (across * GRID.size / 2 - 0.008 - sized.z) * keep; sized.w += (deep * GRID.size / 2 - 0.008 - sized.w) * keep;
      onFloor.piece.value.set(own.x.value, own.z.value, w * side + d * (1 - side), d * side + w * (1 - side));

      for (const part of [floor, wall, lining, studs]) part.matrixWorldNeedsUpdate = true;
      const tipY = HINGE + FLOOR.long * Math.sin(angle), tipZ = FLOOR.long * Math.cos(angle);
      for (let i = 0; i < 4; i++) corners[i].set(i & 1 ? 0.95 : -0.95, i & 2 ? 0.55 : -0.56, i & 2 && i & 1 ? 0 : -0.06);
      corners[4].set(-FLOOR.half, tipY, tipZ); corners[5].set(FLOOR.half, tipY, tipZ);
      corners[6].set(0.95, F + WALL.high * stood, WALL.to).applyMatrix4(cover);
      if (stood < 0.5) corners[6].copy(corners[5]);
      corners[7].copy(corners[4]); corners[7].y += 0.5 * clamp(spots.value[2].w, 0, 1) * open;
    },
    grab(ray) {
      const found = running && find(ray, window.matchMedia('(pointer: coarse)').matches);
      if (!found) { mark(ray); return false; }
      // Still coming up: a finger there is meant for the room, and not for the next word.
      if (!up(found.piece) || loose[found.piece].trip) return true;
      const own = loose[found.piece], at = level(ray, found.y);
      hand = { ...found, x: own.x.value, z: own.z.value, dx: own.x.value - (at?.x ?? own.x.value), dz: own.z.value - (at?.z ?? own.z.value), moved: false, beside: found.near ? { ray: ray.clone(), active } : null };
      own.trail.length = 0;
      active = found.piece;
      keys = null;
      known = true;
      return true;
    },
    slide(ray) {
      if (!hand) return;
      const at = level(ray, hand.y);
      if (!at) return;
      hand.moved = true;
      // In short steps, so that it goes round another and not through it.
      const turn = layout[hand.piece].turn, toX = clamp(at.x + hand.dx, -2, 2), toZ = clamp(at.z + hand.dz, -2, 2), steps = Math.max(1, Math.ceil(Math.hypot(toX - hand.x, toZ - hand.z) / 0.04)), fromX = hand.x, fromZ = hand.z;
      for (let i = 1; i <= steps; i++) {
        const next = clear(hand.piece, hand.x + (toX - fromX) / steps, hand.z + (toZ - fromZ) / steps, turn);
        if (!next) continue;
        hand.x = next.x; hand.z = next.z;
        loose[hand.piece].trail.push(next);
      }
      layout[hand.piece] = nearest(hand.piece, hand.x, hand.z, turn) ?? layout[hand.piece];
    },
    drop(tap) {
      if (!hand) return;
      const { piece, moved, beside } = hand;
      hand = null;
      // Dragged, it lands by itself.
      if (moved) loose[piece].trail.push(middleOf(piece, layout[piece]));
      if (!tap) return;
      // Only close to it, on a square with nothing on it: that is a tap on the floor.
      const at = beside && floorAt(beside.ray), free = at && layout.every((other, i) => {
        const [wide, long] = cellsOf(i, other.turn), middle = middleOf(i, other);
        return Math.abs(at.x - middle.x) > wide * GRID.size / 2 || Math.abs(at.z - middle.z) > long * GRID.size / 2;
      });
      if (free) { active = beside!.active; sendTo(at); } else turnIt(piece);
    },
    tap(ray) {
      // On an empty square: what was touched last goes there.
      // While the cover falls, a tap on the lower part of it, where the floor comes, is meant for the room, and not for the next word.
      if (running && clock < PLAN.fall && ray.origin.y - ray.origin.z * ray.direction.y / ray.direction.z < 0.12) return true;
      const at = running && floorAt(ray);
      if (!at) return false;
      sendTo(at);
      return true;
    },
    hover(ray) { over = ray && running && up(PIECES.length - 1) ? find(ray, false)?.piece ?? -1 : -1; },
    key(name) {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[name];
      if (!by && name !== 'Enter' && name !== ' ') return null;
      known = true;
      keys = document.activeElement;
      if (name === ' ') { active = (active + 1) % PIECES.length; return where(active); }
      if (!by) { turnIt(active); return `${PIECES[active].name}, facing ${FACING[euclideanModulo(layout[active].turn, 4)]}`; }
      const spot = { ...layout[active], column: layout[active].column + by[0], row: layout[active].row + by[1] };
      if (fits(active, spot)) { layout[active] = spot; loose[active].up.hit(1.1); send(active); } else refuse(active, by[0], by[1]);
      return where(active);
    },
    dispose() {
      for (const part of [floor, wall, lining, pieces, pools, studs]) { part.geometry.dispose(); part.material.dispose(); }
    },
  };
}
