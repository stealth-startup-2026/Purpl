import type { Object3D } from 'three';
import { loft, solid, vec, type Ramp } from '@/components/team/headKit';
import type { Kind } from '../sentence';
import { SITE } from './buildings';
import { BACK, FLOOR, GRASS, GROUND, INK, LEAF, LILAC, PURPLE, REST_YAW, SHEET, SLATE, STONE, bar, carve, cutout, flat, group, hewn, lettering, patch, quad, turned } from './kit';

/** Lamp glass, off and on. */
const COLD: Ramp = ['#8f7aa3', '#c3b3d1', '#e4dbec'];
const HOT: Ramp = ['#ffe0c4', '#fff0e0', '#ffffff'];

/**
 * The ground. It does not turn with the place: its top is a paler purple with a
 * few big planes, and its cut front is exactly the page's purple, so it and the
 * sheet below are one shape. Wide enough to run off both sides of any picture:
 * the outermost plane on each side is only met by the widest, shortest one, and
 * is counted from -1 so that the planes between keep their shapes.
 */
export function ground() {
  const across = [-24, -9, -5, -3.1, -1.7, -.5, .6, 1.8, 3.2, 5.2, 9, 24], lift = 10;
  const row = (z: number, wave: number, seed: number, up: number) => across.map((x, n) => {
    const i = n - 1;
    return vec(x + (wave ? .3 * Math.sin(i * 1.7 + seed) : 0), lift + up * (.5 + .5 * Math.sin(i * 2.1 + seed)), z + wave * Math.sin(i * 2.3 + seed));
  });
  const rows = [row(BACK, 0, 0, 0), row(-.5, .3, 1, .6), row(.95, .2, 2.4, .6), row(1.9, .08, 4, 0)];
  const tops = rows.slice(0, -1).flatMap((back, r) => back.slice(0, -1).flatMap((a, n) => {
    const b = back[n + 1], c = rows[r + 1][n + 1], d = rows[r + 1][n];
    return (n + 1 + r) % 2 ? [a, d, c, a, c, b] : [a, d, b, d, c, b];
  }));
  // Cut with real slopes, so the planes take different tones, then pressed almost flat for things to stand on.
  const top = solid(tops, ['#3a1170', '#47207f', '#522a8c']);
  top.scale.y = .02;
  top.position.y = GROUND - .016 - lift * .02;
  const front = solid(rows[3].slice(0, -1).flatMap((p, i) => {
    const q = rows[3][i + 1], a = vec(p.x, GROUND - .016, p.z), b = vec(q.x, GROUND - .016, q.z), c = vec(q.x, -6, q.z), d = vec(p.x, -6, p.z);
    return [d, c, b, d, b, a];
  }), flat(SHEET));
  return group(top, front);
}
/** A spot on the ground as the picture shows it at rest: across, then towards you. */
const spot = (across: number, near: number) => { const c = Math.cos(REST_YAW), s = Math.sin(REST_YAW); return [across * c - near * s, across * s + near * c] as const; };
/** And back: where the picture shows a point of the ground. */
const seen = (x: number, z: number) => { const c = Math.cos(REST_YAW), s = Math.sin(REST_YAW); return [x * c + z * s, z * c - x * s] as const; };
/** What was here before anything was asked for: grass, a few stones and a box of tools. It never changes. */
export const yard = () => group(
  ...([[-2.0, 1.02, 1], [.96, 1.62, .7], [1.62, 1.36, .9], [-1.95, .2, .9], [.55, -1.2, .8], [-1.2, -1.15, 1]] as const).map(([a, b, size]) => tuft(...spot(a, b), size, GRASS)),
  ...([[-1.86, 1.42, .045], [.42, 1.78, .035], [1.24, 1.72, .045]] as const).map(([a, b, r], i) => { const [x, z] = spot(a, b); return turned(x, FLOOR, z, [[0, r], [r * .8, r * .95], [r * 1.15, r * .4]], STONE, 5, .16, i); }));
/** Where the tools stand: clear of the path, of whatever stands in front of the building, and of what Kevin puts down. The other choices have no room, so there they are packed away. */
export const TOOLS: Partial<Record<Kind | 'plot', readonly [number, number]>> = { plot: [-.06, 1.64], website: [-.06, 1.64], planner: [-.06, 1.64] };
export const toolbox = ([across, near]: readonly [number, number]) => {
  const [bx, bz] = spot(across, near), y = FLOOR;
  return group(
    hewn({ x: bx, y, z: bz + .07, w: .32, h: .1, d: .15, cut: .005 }, PURPLE, 2), hewn({ x: bx, y: y + .1, z: bz + .075, w: .33, h: .02, d: .16 }, INK),
    ...[-.13, .13].map(d => bar(vec(bx + d, y + .1, bz), vec(bx + d * .8, y + .19, bz), .022, INK)), bar(vec(bx - .12, y + .19, bz), vec(bx + .12, y + .19, bz), .03, LILAC),
    bar(vec(bx - .07, y + .11, bz + .03), vec(bx - .02, y + .19, bz + .05), .022, STONE), hewn({ x: bx, y: y + .04, z: bz + .08, w: .05, h: .04, d: .02 }, LILAC));
};
/** The paint for the sign, with the stick still in it. */
export const paint = () => {
  const [x, z] = spot(-1.53, 1.03), y = FLOOR;
  return group(turned(x, y, z, [[0, .075], [.13, .08]], STONE, 8), turned(x, y + .131, z, [[0, .066], [.004, .066]], PURPLE, 8), hewn({ x: x + .02, y: y + .06, z: z + .085, w: .04, h: .074, d: .02 }, PURPLE), bar(vec(x - .03, y + .13, z), vec(x + .1, y + .23, z - .04), .02, LILAC));
};
/** A low fence along the back, either side of the building. */
export const fence = () => group(...[[-2.0, 5], [1.12, 3]].flatMap(([from, count]) => [
  ...Array.from({ length: count }, (_, i) => cutout([[-.045, 0], [.045, 0], [.045, .34], [0, .41], [-.045, .34]], from + i * .19, FLOOR, -1.02 + .012 * Math.sin(i * 5), 1, .03, STONE)),
  ...[.1, .25].map(up => hewn({ x: from + (count - 1) * .095, y: FLOOR + up, z: -1.02, w: count * .19, h: .04, d: .03 }, ['#5a2f8f', '#7d50ab', '#a593b4']))]));
/** The pool a lamp throws round its own foot. */
/** Everything the lamp lights itself lies on top of its own shadow. */
export const pool = () => patch(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return [LAMP.x + .06 + Math.cos(a) * .52, LAMP.z + .08 + Math.sin(a) * .46] as const; }), '#5f3597', .014);
/** Marked out with pegs and string, before anything is chosen. */
export function pegs() {
  const at = [[-1.0, .62], [.98, .62], [.98, -.72], [-1.0, -.72]] as const, g = group();
  at.forEach(([x, z], i) => {
    const [nx, nz] = at[(i + 1) % 4], y = FLOOR + .27;
    g.add(hewn({ x, y: FLOOR, z: z + .05, w: .1, h: .36, d: .1, top: .72, cut: .006 }, PURPLE, i), hewn({ x, y: FLOOR + .35, z: z + .036, w: .074, h: .04, d: .074 }, LILAC));
    g.add(bar(vec(x, y, z), vec(nx, y, nz), .022, LILAC));
  });
  // A strip of cloth on the string, a stack of planks and a pot of paint: work is about to start.
  g.add(cutout([[0, 0], [.13, -.03], [.02, -.13]], -.32, FLOOR + .27, .63, 1, .012, PURPLE));
  [0, 1, 2].forEach(i => g.add(hewn({ x: .56 + i * .015, y: FLOOR + i * .06, z: -.3 + i * .02, w: .6 - i * .07, h: .055, d: .2 }, i % 2 ? COLD : LILAC, i)));
  return g;
}
/** Three steps from the front of the ground to the door, evenly spaced, each turned a little more towards the visitor. */
const path = (kind?: Kind) => {
  const { x, z, out = 0 } = kind ? SITE[kind].door : { x: -.5, z: .44, out: 0 }, c = Math.cos(REST_YAW), s = Math.sin(REST_YAW), wall = z + out;
  const across = x * c + wall * s - .04, from = wall * c - x * s + .5, to = 1.72;
  return { across, stones: [0, 1, 2].map(i => ({ at: spot(across - .03 * i, from + (to - from) * i / 2), turn: .2 + i * .1, w: .37 + i * .05, d: .15 })) };
};
/** Where the rock stands, view first: in the way, near the front, and the same place whatever is built. */
const ROCK = [-.72, 1.52] as const;
export const way = () => { const [x, z] = spot(...ROCK); return { x, z }; };
/** Where someone stands to break it: beside it, side on. */
export const beside = () => { const [x, z] = spot(ROCK[0] - .45, ROCK[1] + .02); return { x, y: FLOOR, z, turn: 1.75 }; };
/** The mallet for the rock, made around the foot of its handle. `down` stands it on its head. */
export const mallet = (down = false) => group(hewn({ x: 0, y: down ? 0 : .26, z: .1, w: .13, h: .12, d: .2, cut: .006 }, PURPLE), bar(vec(0, down ? .1 : 0, 0), vec(0, down ? .36 : .28, 0), .034, LILAC));
/** It leans on the rock, and afterwards lies where he put it down, clear of every path. */
export const leaning = (broken: boolean) => {
  const [x, z] = broken ? spot(-1.36, 1.36) : spot(ROCK[0] - .34, ROCK[1] + .06), it = mallet(true), g = group(it);
  it.rotation.set(0, broken ? .3 : .4, broken ? -1.45 : -.5, 'YXZ');
  g.position.set(x, FLOOR + (broken ? .06 : .035), z);
  g.scale.setScalar(.85);
  return g;
};
/** What is in the way. */
export const rock = () => {
  const { x: rx, z: rz } = way(), size = .58;
  const ring = (y: number, k: number, dx = 0) => ([[-.34, .2], [-.08, .34], [.24, .27], [.38, 0], [.2, -.26], [-.16, -.28], [-.38, -.04]] as const)
    .map(([x, z], i) => vec(rx + (dx + x * k) * size, FLOOR + (y + (i % 2 ? .05 : 0)) * size, rz + z * k * size));
  return solid(loft([ring(0, 1), ring(.2, 1.06), ring(.42, .7, -.06), ring(.54, .25, -.02)]), LILAC);
};
/** The same stone in five pieces: three steps, and two that stand either side of the first one. */
export const steps = (kind?: Kind) => {
  const { stones } = path(kind), near = stones[2];
  const slab = ({ at: [x, z], turn, w, d }: (typeof stones)[number], i: number) => { const g = group(hewn({ x: 0, y: FLOOR - .01, z: d / 2, w, h: .055, d, top: .94, cut: .006 }, LILAC, i * 2)); g.position.set(x, 0, z); g.rotation.y = turn; return g; };
  const post = (side: number) => { const c = Math.cos(REST_YAW), s = Math.sin(REST_YAW), by = side * .36; return turned(near.at[0] + by * c, FLOOR, near.at[1] + by * s, [[0, .055], [.09, .06], [.14, .025]], LILAC, 5, .12, side + 2); };
  return [...stones.map(slab), post(-1), post(1)];
};
/** Where in the whole rock each of the five comes from, how flat it lands, and how long it waits. The one that goes furthest is at the back. */
const CHUNKS = [[.0, -.1, .2, .0], [.1, .0, .2, .1], [-.05, .09, .2, .2], [-.17, .0, .5, .05], [.17, .12, .5, .15]] as const;
/** The rock cut through along straight cracks, one piece for each step or stone it becomes. */
export const shards = () => {
  const { x, z } = way(), whole = rock();
  return CHUNKS.map(([dx, dz, flat, wait], i) => {
    const cuts = CHUNKS.filter((_, j) => j !== i).map(([ox, oz]) => { const normal = vec(dx - ox, 0, dz - oz).normalize(); return [normal, normal.dot(vec(x + (dx + ox) / 2, 0, z + (dz + oz) / 2))] as const; });
    const far = Math.hypot(dx, dz);
    return { piece: carve(whole, cuts, '#6b4f8a'), from: [x + dx, z + dz] as const, away: [dx / far * .035, dz / far * .035] as const, flat, wait };
  });
};
/** Warm light that falls out of a door left open. */
export const doorlight = (kind: Kind) => {
  const { x, z: wall, w, out = 0 } = SITE[kind].door, z = wall + out + .1, [l, lz] = seen(x - w / 2, z), [r, rz] = seen(x + w / 2, z);
  return patch([spot(l, lz), spot(r, rz), spot(r + .04, rz + .4), spot(l - .04, rz + .4)], '#6b3d8a', .006);
};
/** How wide the pale edge round each light is. */
const EDGE = .065;
/** What the press lets out: light from the open door all down the path, light under the window, a wider pool at the lamp, and small lamps in the trees. */
export const spill = (kind: Kind) => {
  const { x, z: wall, w, out = 0 } = SITE[kind].door, z = wall + out + .09, [a, b] = SITE[kind].shine;
  // From the wall towards you: the two corners at the wall, then how far it reaches and from where to where. The edge is the same shape, a little bigger all round.
  const fall = ([l, lz]: readonly [number, number], [r, rz]: readonly [number, number], reach: number, left: number, right: number) => [[EDGE, '#94608f', .0065], [0, '#dcae98', .009]].map(([e, colour, up]) =>
    patch([spot(l - (e as number), lz), spot(r + (e as number), rz), spot(right + (e as number), reach + (e as number)), spot(left - (e as number), reach + (e as number))], colour as string, up as number));
  const from = seen(x - w / 2, z), to = seen(x + w / 2, z), middle = (from[0] + to[0]) / 2, sill = [seen(a, .47), seen(b, .47)] as const;
  /** Where the light from the door has got to, level with the end of the window's. */
  const beside = to[0] + (middle + .37 - to[0]) * (1.04 - to[1]) / (1.78 - to[1]);
  const ring = (r: number, colour: string, up: number) => patch(Array.from({ length: 9 }, (_, i) => { const t = i / 9 * Math.PI * 2; return [LAMP.x + .06 + Math.cos(t) * r, LAMP.z + .08 + Math.sin(t) * r * .9] as const; }), colour, up);
  const hot = (at: readonly (readonly [number, number, number])[], [tx, tz, size]: readonly [number, number, number]) => group(...at.map(([dx, y, dz], i) => turned(tx + dx * size, FLOOR + y * size, tz + dz * size, [[0, .02], [.045, .058], [.09, .02]], HOT, 5, 0, i)));
  const [left, right] = TREES, lit = kind === 'website' || kind === 'store' || kind === 'planner';
  return {
    door: group(...fall(from, to, 1.78, middle - .43, middle + .37)),
    // Only where a window comes down to the ground and nothing stands in its light.
    window: lit && group(...fall(sill[0], sill[1], 1.04, Math.max(sill[0][0] - .04, beside + EDGE * 2 + .05), sill[1][0] + .03)),
    lamp: group(ring(.54, '#94608f', .015), ring(.47, '#dcae98', .017)),
    trees: [hot([[-.3, .56, .44], [-.12, .86, .46], [-.36, .84, .34], [.06, 1.16, .34], [-.06, 1.34, .28], [.22, 1.0, .4]], [left[0], left[1], left[2]]), hot([[-.2, .72, .24], [.17, .78, .24], [-.03, .92, .27], [-.17, 1.1, .2], [.15, 1.16, .17], [0, 1.36, .13]], [right[0], right[1], right[2]])],
  };
};
export const mat = (kind: Kind) => { const { x, z: wall, w, out = 0 } = SITE[kind].door, z = wall + out; return group(hewn({ x, y: FLOOR, z: z + .3, w: w * 1.02, h: .022, d: .17 }, PURPLE), hewn({ x, y: FLOOR, z: z + .275, w: w * .84, h: .026, d: .12 }, ['#5f25d4', '#8a55f5', '#b28dff'])); };

/** A thin frame that stands proud of a face, the shade it throws on it from above and from the left, and a bolt in each corner. `y` is the foot of it, `z` its front, `t` how thick. */
const rails = (w: number, h: number, y: number, z: number, t: number, ramp: Ramp, shade: string) => group(
  ...[y, y + h].map((at, i) => hewn({ x: 0, y: at - t / 2, z, w: w + t, h: t, d: .08, cut: .003 }, ramp, i)),
  ...[-1, 1].map(s => hewn({ x: s * w / 2, y: y + t / 2, z: z - .004, w: t, h: h - t, d: .07, cut: .003 }, ramp, s + 3)),
  hewn({ x: 0, y: y + h - t / 2 - .02, z: z - .021, w: w - t, h: .02, d: .008 }, flat(shade)), hewn({ x: -w / 2 + t / 2 + .008, y: y + t / 2, z: z - .021, w: .016, h: h - t, d: .008 }, flat(shade)),
  ...[-1, 1].flatMap(s => [y, y + h].map(at => hewn({ x: s * w / 2, y: at - .013, z: z + .01, w: .026, h: .026, d: .02 }, LILAC))));
/** The bolt the board swings on while it is written on: the top left one, from the middle of its foot. */
export const boltOf = (w: number, h: number) => [-w / 2 - .012, h + .012] as const;

/** Who it is for. The board hangs on the building, or on two pegs if there is no building yet. */
export function board(kind: Kind | undefined, font: string) {
  const { x, y, z, w, h, ramp, ink } = kind ? SITE[kind].board : { x: 0, y: -.16, z: -.5, w: 1.6, h: .33, ramp: LILAC, ink: SHEET };
  const pale = ramp === LILAC, shade = pale ? '#b9a6cb' : INK[0], words = lettering(w, h, ink, shade, font);
  // A dark frame, so a pale board shows on a pale wall. It sits outside the face, so the words keep all their room.
  const wood = group(hewn({ x: 0, y: 0, z: 0, w, h, d: .06, cut: .006 }, ramp, 1.2), rails(w + .024, h + .024, -.012, .026, .034, pale ? SLATE : PURPLE, shade));
  words.position.set(0, h / 2, .012);
  if (!kind) wood.add(...[-.55, .55].map(dx => hewn({ x: dx, y: FLOOR - y, z: -.06, w: .08, h: h - FLOOR + y - .06, d: .07 }, INK)));
  if (kind === 'store' || kind === 'planner') wood.add(...[-.42, .42].map(k => hewn({ x: w * k, y: -.05, z: -.05, w: .06, h: .1, d: .06 }, PURPLE)));
  // On the phone it is a message: a picture of who sent it, and a corner to point with.
  if (kind === 'app') wood.add(cutout([[-.12, .02], [.1, .02], [-.1, -.1]], -w / 2 + .2, 0, -.014, 1, .045, ramp));
  return { wood, words, at: vec(x, y, z), turn: 0 };
}

/** Sits on the sign and minds nobody. */
const bird = (x: number, y: number, z: number) => [solid(loft([[x + .085, .05, .008], [x + .03, .055, .032], [x - .025, .06, .04], [x - .05, .085, .02]].map(([at, up, r]) => ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).map(([a, b]) => vec(at, y + up + b * r, z + a * r)))), INK),
  hewn({ x: x - .045, y: y + .075, z: z + .028, w: .055, h: .055, d: .055, top: .8 }, INK), hewn({ x: x - .082, y: y + .092, z: z + .01, w: .03, h: .016, d: .016 }, ['#ecb394', '#ecb394', '#ffe0c4']), hewn({ x: x - .055, y: y + .102, z: z + .032, w: .012, h: .012, d: .01 }, LILAC), hewn({ x: x - .01, y, z: z + .012, w: .01, h: .03, d: .02 }, SLATE)];
/** `hang` is the height it swings about. */
export const SIGN = { w: 1.0, h: .46, foot: -.3, hang: .26 };
/** The visitor's name on a board that hangs from two short chains. */
export function sign(font: string) {
  const { w, h, foot } = SIGN, top = foot + h;
  const post = group(hewn({ x: 0, y: FLOOR, z: -.06, w: .11, h: top - FLOOR + .17, d: .1, cut: .004 }, LILAC, 1), hewn({ x: 0, y: top + .09, z: -.05, w: w * .86, h: .07, d: .11 }, LILAC),
    hewn({ x: 0, y: top + .16, z: -.03, w: .17, h: .05, d: .16, top: .6 }, PURPLE), ...[-1, 1].map(s => bar(vec(s * .03, top - .16, -.1), vec(s * .24, top + .1, -.1), .045, COLD)));
  const panel = group(hewn({ x: 0, y: foot, z: .05, w, h, d: .09, cut: .006 }, PURPLE, 1.2), rails(w - .03, h - .01, foot + .005, .076, .04, ['#3b1591', '#5f25d4', '#8a55f5'], '#5f25d4'),
    ...[-.38, .38].flatMap(x => [0, 1].map(i => hewn({ x: x * w + (i ? .008 : -.008), y: top - .01 + i * .052, z: .01 + i * .012, w: .034, h: .06, d: .02 }, SLATE))));
  const words = lettering(w, h, '#ffffff', '#4a1cb0', font);
  words.position.set(0, foot + h / 2, .062);
  return { post, panel, words, bird: group(...bird(-.34, top + .16, -.08)), at: vec(-1.445, 0, .95), turn: .2 };
}
/** Stands behind the sign and looks over its corner. */
export const LAMP = vec(-1.3, .46, .4);
export const lamp = (on: boolean) => {
  const { x, y, z } = LAMP;
  return group(hewn({ x, y: FLOOR, z: z + .03, w: .055, h: y - FLOOR, d: .055 }, INK), hewn({ x, y: FLOOR, z: z + .06, w: .13, h: .08, d: .12, top: .6 }, INK),
    hewn({ x, y, z: z + .075, w: .13, h: .17, d: .13, top: 1.25 }, on ? HOT : COLD), hewn({ x, y: y - .02, z: z + .09, w: .16, h: .03, d: .16 }, INK), hewn({ x, y: y + .17, z: z + .11, w: .22, h: .06, d: .22, top: .4 }, INK));
};

export const MAIL = vec(1.79, FLOOR, .92);
/** Things on the letterbox turn a little towards the visitor. */
export const MAIL_TURN = .25;
/** How to reach you, made around its own foot. */
export const letterbox = () => group(
  hewn({ x: 0, y: 0, z: -.1, w: .11, h: .34, d: .1, cut: .004 }, LILAC), hewn({ x: 0, y: 0, z: -.04, w: .24, h: .05, d: .22, top: .8 }, INK),
  hewn({ x: 0, y: .32, z: .06, w: .58, h: .3, d: .4, cut: .016 }, LILAC, 1), hewn({ x: 0, y: .61, z: .03, w: .52, h: .016, d: .34 }, INK),
  hewn({ x: 0, y: .6, z: .096, w: .61, h: .045, d: .13 }, flat('#eae2f0')),
  hewn({ x: 0, y: .47, z: .085, w: .36, h: .065, d: .03 }, INK), hewn({ x: 0, y: .45, z: .1, w: .4, h: .02, d: .04 }, COLD),
  hewn({ x: 0, y: .36, z: .085, w: .05, h: .05, d: .02 }, PURPLE));
/** The lid turns on its back edge, so the letter goes in through the top. Made around that edge. */
export const LID = vec(0, .625, -.36);
export const lid = () => solid(loft([quad(0, 0, .31, .58, .32), quad(0, .045, .3, .56, .3), quad(0, .09, .2, .42, .1)]), LILAC);
/** Down until the letter is in. It turns about its own foot. */
/** The flag points in, and is purple, so it shows against the pale box and the sky. */
export const FLAG = vec(.305, .6, .04);
export const flag = () => group(hewn({ x: 0, y: -.02, z: .02, w: .035, h: .62, d: .035 }, INK), cutout([[0, .61], [0, .43], [-.21, .43], [-.16, .52], [-.21, .61]], -.01, 0, .0, 1, .03, PURPLE));

/** How many dashes the address gets, at most. */
export const DASHES = 14;
/** An envelope, made around its own middle. The dashes grow with what is typed: cut marks, not the address. */
export function envelope() {
  const w = .5, h = .35;
  const paper = group(hewn({ x: 0, y: -h / 2, z: 0, w, h, d: .035, cut: .006 }, ['#a593b4', '#d8cbe3', '#efe8f6']), cutout([[-w / 2, h / 2], [0, .045], [w / 2, h / 2]], 0, 0, .0, 1, .012, flat('#d0c1df')),
    hewn({ x: w / 2 - .07, y: h / 2 - .1, z: .026, w: .075, h: .08, d: .02 }, PURPLE));
  const dashes: Object3D[] = Array.from({ length: DASHES }, (_, i) => hewn({ x: -.192 + i % 7 * .064, y: i < 7 ? -.045 : -.115, z: .012, w: .045, h: .034, d: .01 }, flat(SHEET)));
  return { paper, dashes };
}

/** A tree, cut like the heads' hair: one core, and three lumps laid over it. */
export const tree = (x: number, z: number, size: number, seed: number, slim = false) => {
  if (slim) {
    const puff = (dx: number, y: number, dz: number, r: number, n: number) => turned(dx, y, dz, [[-.85 * r, .5 * r], [-.1 * r, r], [.55 * r, .78 * r], [.95 * r, .24 * r]], LEAF, 5, .13, seed + n);
    const tall = group(turned(0, .56, 0, [[0, .13], [.2, .27], [.52, .24], [.82, .07]], LEAF, 6, .1, seed), puff(-.12, .8, .1, .19, 1), puff(.14, .9, .08, .18, 2), puff(0, 1.18, .05, .18, 3),
      hewn({ x: 0, y: 0, z: .05, w: .1, h: .62, d: .1, top: .8 }, INK), bar(vec(.02, .42, .0), vec(.15, .64, .03), .045, INK),
      ...([[-.18, .88, .27], [.16, .72, .24], [.04, 1.0, .25], [-.06, 1.26, .2], [.2, 1.02, .22]] as const).map(([a, y, b], i) => turned(a, y, b, [[0, .012], [.03, .038], [.06, .012]], i % 2 ? PURPLE : ['#a07bc4', '#c9b0dc', '#ffffff'], 4, 0, i)));
    tall.position.set(x, FLOOR, z); tall.scale.setScalar(size);
    return tall;
  }
  const lump = (dx: number, y: number, dz: number, r: number, n: number) => turned(dx, y, dz, [[-.85 * r, .5 * r], [-.1 * r, r], [.55 * r, .78 * r], [.95 * r, .24 * r]], LEAF, 5, .13, seed + n);
  const g = group(turned(0, .4, 0, [[0, .24], [.28, .44], [.7, .36], [1.02, .1]], LEAF, 6, .1, seed), lump(-.25, .74, .17, .31, 1), lump(.27, .9, .14, .28, 2), lump(.02, 1.22, .07, .27, 3),
    hewn({ x: 0, y: 0, z: .06, w: .13, h: .48, d: .13, top: .8 }, INK),
    // Out in flower.
    ...([[-.34, .72, .42], [-.12, .98, .43], [.3, .98, .4], [.03, 1.28, .32], [.38, .72, .32], [-.4, .95, .3], [.12, .64, .45]] as const).map(([a, y, b], i) => turned(a, y, b, [[0, .012], [.035, .045], [.07, .012]], i % 3 ? ['#a07bc4', '#c9b0dc', '#ffffff'] : PURPLE, 4, 0, i)));
  g.position.set(x, FLOOR, z); g.scale.setScalar(size);
  return g;
};
export const tuft = (x: number, z: number, size: number, ramp = LEAF) => group(...[-1, 0, 1].map(i => {
  const up = (.21 - Math.abs(i) * .06) * size, lean = i * .09 * size, w = .035 * size;
  return solid(loft([[vec(x + i * .05 * size - w, FLOOR, z), vec(x + i * .05 * size + w, FLOOR, z), vec(x + i * .05 * size, FLOOR, z - w)], [vec(x + i * .05 * size + lean - .004, FLOOR + up, z), vec(x + i * .05 * size + lean + .004, FLOOR + up, z), vec(x + i * .05 * size + lean, FLOOR + up, z - .004)]]), ramp);
}));
/** Flowers along the front of the place, once everything is in. */
export const flower = (across: number, near: number, tall: number, seed: number) => {
  const [x, z] = spot(across, near);
  return group(bar(vec(x, FLOOR, z), vec(x + .015, FLOOR + tall, z), .016, GRASS), turned(x + .015, FLOOR + tall - .01, z, [[0, .014], [.035, .046], [.06, .03]], seed % 2 ? LILAC : PURPLE, 4, 0, seed));
};
export const FLOWERS = [[-1.64, 1.56, .14], [-1.55, 1.61, .1], [-1.45, 1.56, .16], [-2.02, 1.2, .15], [-1.93, 1.25, .11]] as const;
/** Two trees, each with a tuft of grass. The one on the right is slim, so all of it stands inside the picture. */
export const TREES = [[-1.5, -.8, 1.25, .4, false], [...spot(1.7, -.35), 1, 1.9, true]] as const;
export const TUFTS: readonly (readonly [number, number, number])[] = [[-1.78, .55, 1], [...spot(1.52, -.2), .8]];
