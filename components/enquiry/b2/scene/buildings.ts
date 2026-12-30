import type { Object3D } from 'three';
import { loft, solid, vec, type FlatPoint, type Ramp } from '@/components/team/headKit';
import type { Kind } from '../sentence';
import { DUSK, FLOOR, GLOW, GRASS, INK, LILAC, PURPLE, REST_YAW, SHEET, SLATE, STONE, bar, carve, cutout, drum, flat, group, hewn, plain, quad, turned, whole, type Box, type V } from './kit';

import type { Manner } from './crew';

type Spot = { x: number; y: number; z: number; turn: number } & Manner;
type Site = {
  /** `up` is the step it stands on, `out` how far that step comes forward. */
  door: { x: number; z: number; w: number; h: number; up?: number; out?: number };
  /** Where the visitor's words go: middle, foot, front. */
  board: { x: number; y: number; z: number; w: number; h: number; ramp: Ramp; ink: string };
  jaden: Spot;
  /** The window, or what is lit like one: left and right. */
  shine: readonly [number, number];
  /** How far back the camera stands. */
  far: number;
};
const pale = { ramp: LILAC, ink: SHEET };
/** What the rest of the place needs to know about each building. */
export const SITE: Record<Kind, Site> = {
  website: { door: { x: -.5, z: .44, w: .42, h: .86 }, board: { x: 0, y: .0, z: .5, w: 1.6, h: .31, ...pale }, jaden: { x: .06, y: 1.07, z: -.1, turn: .5, sit: true }, shine: [-.04, .74], far: 9.9 },
  store: { door: { x: -.5, z: .44, w: .42, h: .8 }, board: { x: -.32, y: .54, z: .5, w: 1.24, h: .32, ramp: INK, ink: '#ffffff' }, jaden: { x: .9, y: .54, z: .3, turn: .1 }, shine: [-.07, .73], far: 9.9 },
  app: { door: { x: 0, z: .4, w: .36, h: .42, up: .09, out: .2 }, board: { x: .52, y: .3, z: .68, w: 1.1, h: .33, ...pale }, jaden: { x: -.88, y: -.025, z: .235, turn: .1, hold: true }, shine: [.26, .5], far: 9.9 },
  planner: { door: { x: -.62, z: .4, w: .4, h: .86 }, board: { x: -.14, y: .36, z: .54, w: 1.34, h: .32, ramp: INK, ink: '#ffffff' }, jaden: { x: .84, y: .55, z: .3, turn: .1, reach: true }, shine: [-.24, .88], far: 9.9 },
  renders: { door: { x: -.62, z: .42, w: .4, h: .8 }, board: { x: .02, y: .08, z: .48, w: 1.7, h: .31, ...pale }, jaden: { x: .82, y: .55, z: .25, turn: .1 }, shine: [-.02, .7], far: 9.9 },
  other: { door: { x: -.42, z: .42, w: .4, h: .76 }, board: { x: 0, y: -.27, z: .5, w: 1.44, h: .31, ...pale }, jaden: { x: -.42, y: .53, z: .12, turn: 1.0, look: true }, shine: [.08, .6], far: 9.9 },
};

/** Rows of cut tiles from an eave up to a ridge. Each tile hangs over the one below; every second one is a step paler. */
function tiles(foot: V, head: V, wide: number, narrow: number, rows: number, count: number) {
  const up = head.clone().sub(foot), out = vec(0, -up.z, up.y).normalize();
  if (out.y < 0) out.negate();
  return Array.from({ length: rows * count }, (_, n) => {
    const row = Math.floor(n / count), i = n % count, u0 = row / rows, u1 = (row + 1.12) / rows;
    const at = (side: number, u: number, lift: number) => foot.clone().addScaledVector(up, Math.min(u, 1)).add(vec(side * (wide + (narrow - wide) * Math.min(u, 1)), 0, 0)).addScaledVector(out, lift);
    const l = i / count - .5, r = (i + 1) / count - .5, m = (l + r) / 2, point = .16 / rows;
    const outline = (hang: number, top: number) => [at(l, u0, hang), at(m, u0 - point, hang), at(r, u0, hang), at(r, u1, top), at(l, u1, top)];
    return solid(loft([outline(-.02, -.02), outline(.05, .012)]), (row + i) % 2 ? SLATE : INK);
  });
}
/** A roof slope as a slab: front edge, back edge, how thick. */
const slope = (front: V, back: V, w: number, thick: number, ramp = INK) =>
  solid(loft([-w / 2, w / 2].map(x => [front, back, back, front].map((p, i) => vec(p.x + x, p.y - (i > 1 ? thick : 0), p.z)))), ramp);
/** A small pot with three leaves. */
const pot = (x: number, y: number, z: number, ramp: Ramp = PURPLE) => [turned(x, y, z, [[0, .032], [.06, .048]], ramp, 6),
  ...[-1, 0, 1].map(i => solid(loft([[vec(x + i * .014 - .016, y + .055, z), vec(x + i * .014 + .016, y + .055, z), vec(x + i * .014, y + .055, z - .02)], [vec(x + i * .05 - .003, y + .15 - Math.abs(i) * .03, z), vec(x + i * .05 + .003, y + .15 - Math.abs(i) * .03, z), vec(x + i * .05, y + .15 - Math.abs(i) * .03, z - .003)]]), GRASS))];
const line = (x: number, y: number, z: number, w: number, ramp: Ramp = LILAC, h = .04) => hewn({ x, y, z, w, h, d: .03 }, ramp);

/**
 * The building takes the shape of what was asked for. `bits` are the small things, which arrive last and one by one.
 * `aloft` is set down on the roof, a group at a time, `rig` is put up from the roof, and `sky` hangs in the air.
 */
export function building(kind: Kind) {
  const body = group(), top = group(), front = group(), bits = group(), lit = group(), dark = group(), mover = group(), aloft: Object3D[] = [], rig = group(), sky = group(), marks = group();
  /** A roof that is built in steps: its bare frame, then what is laid on it, one row after another. */
  let roof: { frame: Object3D; rows: Object3D[] } | undefined;
  /** Lamp positions, for the warm light on the walls. */
  const lamps: V[] = [vec(.33, -.4, 1.05)];
  const glass = (b: Box, off: Ramp = DUSK) => { lit.add(hewn(b, GLOW)); dark.add(hewn(b, off)); };
  const plinth = (w: number, d: number, x = 0) => body.add(hewn({ x, y: FLOOR, z: .38, w, h: .1, d: d + .16, cut: .004 }, INK));
  /** Cut stones up the two front corners, long and short by turns. */
  const corners = (half: number, rows: number) => {
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
      const w = i % 2 ? .12 : .19;
      body.add(hewn({ x: s * (half + .014 - w / 2), y: FLOOR + .11 + i * .165, z: .378, w, h: .14, d: i % 2 ? .19 : .12 }, STONE));
    }
  };
  /** A window on the right hand wall. The wall swells in the middle, so it stands well out from it. */
  const side = (x: number, y: number, z: number, h: number, d: number) => {
    front.add(hewn({ x: x + .045, y, z, w: .13, h, d }, INK));
    glass({ x: x + .055, y: y + .05, z: z - .05, w: .13, h: h - .1, d: d - .1 });
    front.add(hewn({ x: x + .06, y: y + .05, z: z - d / 2 + .015, w: .13, h: h - .1, d: .03 }, INK), hewn({ x: x + .06, y: y + h * .52, z: z - .04, w: .13, h: .025, d: d - .08 }, INK), hewn({ x: x + .06, y: y - .05, z: z + .03, w: .17, h: .05, d: d + .06 }, LILAC));
  };

  if (kind === 'website') { // a gabled house whose window is a browser window
    plinth(1.86, 1.1);
    body.add(whole(hewn({ x: 0, y: FLOOR, z: .36, w: 1.7, h: 1.58, d: 1.12, cut: .08 }, LILAC, 3)));
    const eave = vec(0, .46, .7), ridge = vec(0, 1.14, -.2);
    // The gable goes up with the slopes, so it never stands bare above the walls.
    top.add(slope(eave, ridge, 2, .09), slope(ridge, vec(0, .46, -1.1), 2, .09), solid(loft([-.85, .85].map(x => [vec(x, .49, .36), vec(x, 1.08, -.2), vec(x, .49, -.76)])), flat(STONE[1])));
    const laid = tiles(eave, ridge, 2, 2, 3, 8), rows = [0, 1, 2].map(row => group(...laid.slice(row * 8, row * 8 + 8))), cap = group();
    // Rafters, a ridge beam and two battens. The roof hides them once it is on.
    const rafters = [-.92, -.46, 0, .46, .92].flatMap(x => [bar(vec(x, .42, .66), vec(x, 1.05, -.18), .06, PURPLE), bar(vec(x, 1.05, -.22), vec(x, .42, -1.04), .06, SLATE)]);
    roof = { rows: [...rows, cap], frame: group(...rafters, bar(vec(-1, 1.06, -.2), vec(1, 1.06, -.2), .07, SLATE), ...[.3, .66].map(u => { const y = .46 + .63 * u, z = .66 - .84 * u; return bar(vec(-1, y, z), vec(1, y, z), .035, LILAC); })) };
    for (let i = 0; i < 5; i++) cap.add(hewn({ x: -.8 + i * .4, y: 1.1, z: -.12, w: .38, h: .09, d: .16, top: .7 }, i % 2 ? INK : SLATE));
    front.add(hewn({ x: .35, y: -.8, z: .5, w: .9, h: .77, d: .12 }, INK));
    glass({ x: .35, y: -.74, z: .53, w: .78, h: .55, d: .06 }, LILAC);
    front.add(hewn({ x: .35, y: -.17, z: .56, w: .78, h: .12, d: .08 }, PURPLE));
    front.add(hewn({ x: .35, y: -.89, z: .64, w: 1.0, h: .09, d: .24, cut: .008 }, LILAC));
    side(.86, -.62, -.02, .52, .42);
    corners(.85, 6);
    // A window in the roof, lying on the tiles.
    const pane = (x: number, w: number, from: number, to: number, up: number, thick: number, ramp: Ramp) => {
      const along = ridge.clone().sub(eave), out = vec(0, .9, .68).normalize(), at = (u: number, lift: number) => eave.clone().addScaledVector(along, u).addScaledVector(out, lift);
      return solid(loft([x - w / 2, x + w / 2].map(px => [at(from, up), at(from, up + thick), at(to, up + thick), at(to, up)].map(p => vec(px, p.y, p.z)))), ramp);
    };
    cap.add(pane(-.5, .4, .34, .8, .02, .07, STONE));
    for (const x of [-.585, -.415]) { lit.add(pane(x, .14, .4, .74, .06, .04, GLOW)); dark.add(pane(x, .14, .4, .74, .06, .04, DUSK)); }
    // The page in the window: three dots, a picture, some lines, a button.
    for (let i = 0; i < 3; i++) bits.add(hewn({ x: .03 + i * .075, y: -.135, z: .585, w: .045, h: .045, d: .03 }, LILAC));
    bits.add(line(.53, -.13, .585, .3, ['#3b1591', '#5f25d4', '#8a55f5'], .035));
    bits.add(hewn({ x: .17, y: -.52, z: .57, w: .32, h: .28, d: .04, cut: .022 }, PURPLE, 2), cutout([[0, 0], [.1, .13], [.16, .06], [.21, .11], [.28, 0]], .03, -.51, .57, 1, .025, LILAC));
    for (const [y, w] of [[-.29, .28], [-.37, .32], [-.45, .22]]) bits.add(line(.39 + w / 2, y, .56, w, ['#4a4458', '#6d6480', '#8f7aa3']));
    for (let i = 0; i < 3; i++) bits.add(hewn({ x: .11 + i * .24, y: -.7, z: .56, w: .2, h: .12, d: .03 }, i ? ['#8f7aa3', '#c3b3d1', '#c3b3d1'] : PURPLE));
    // The chimney goes in with the ridge, before he sits down beside it.
    cap.add(hewn({ x: .56, y: .78, z: -.32, w: .26, h: .6, d: .26, cut: .012 }, LILAC, 2), hewn({ x: .56, y: 1.37, z: -.28, w: .34, h: .08, d: .34 }, INK), hewn({ x: .56, y: 1.45, z: -.36, w: .15, h: .1, d: .15, top: .8 }, PURPLE));
    bits.add(...pot(-.04, -.8, .585), ...pot(.77, -.8, .585, INK));
    mover.add(cutout([[0, 0], [.1, -.32], [.17, -.2], [.32, -.18]], .5, -.42, .6, .9, .06, INK));
  }
  if (kind === 'store') { // a flat roofed shop
    plinth(1.92, 1.1);
    body.add(whole(hewn({ x: 0, y: FLOOR, z: .36, w: 1.76, h: 1.5, d: 1.12, cut: .08 }, LILAC, 3)));
    top.add(hewn({ x: 0, y: .38, z: .48, w: 1.98, h: .17, d: 1.32, top: .97 }, INK), hewn({ x: 0, y: .34, z: .45, w: 1.88, h: .06, d: 1.24 }, PURPLE));
    front.add(hewn({ x: .33, y: -.82, z: .5, w: .92, h: .7, d: .12 }, INK));
    glass({ x: .33, y: -.76, z: .52, w: .8, h: .6, d: .06 });
    front.add(hewn({ x: .33, y: -.9, z: .7, w: 1.02, h: .09, d: .32, cut: .008 }, LILAC));
    side(.89, -.6, .0, .5, .44);
    corners(.88, 6);
    // Bulbs along the edge of the roof.
    for (let i = 0; i < 8; i++) glass({ x: -.88 + i * .2514, y: .425, z: .51, w: .055, h: .055, d: .05 });
    // The awning: sloped stripes with a real edge, and a cut flap hanging off each.
    for (let i = 0; i < 7; i++) {
      const a = -.64 + i * .21, b = a + .21, ramp = i % 2 ? LILAC : PURPLE;
      front.add(plain(solid(loft([[vec(a, -.04, .92), vec(b, -.04, .92), vec(b, .2, .36), vec(a, .2, .36)], [vec(a, .01, .94), vec(b, .01, .94), vec(b, .28, .36), vec(a, .28, .36)]]), ramp)));
      front.add(plain(cutout([[0, .02], [0, -.09], [.06, -.15], [.15, -.15], [.21, -.09], [.21, .02]], a, 0, .91, 1, .04, i % 2 ? ['#8f7aa3', '#c3b3d1', '#e4dbec'] : ['#3b1591', '#5f25d4', '#8a55f5'])));
    }
    // Goods on the shelf, in the window and out on the sill.
    bits.add(hewn({ x: .33, y: -.47, z: .57, w: .78, h: .035, d: .06 }, INK));
    [[.05, .14, PURPLE], [.2, .1, INK], [.36, .16, PURPLE], [.5, .09, INK], [.63, .13, PURPLE]].forEach(([x, h, ramp], i) =>
      bits.add(hewn({ x: x as number, y: -.435, z: .575, w: .1, h: h as number, d: .05, top: i % 2 ? .7 : 1 }, ramp as Ramp)));
    bits.add(turned(.08, -.76, .55, [[0, .06], [.1, .08], [.18, .03], [.24, .04]], PURPLE), hewn({ x: .27, y: -.76, z: .575, w: .15, h: .2, d: .05 }, INK), hewn({ x: .27, y: -.7, z: .59, w: .09, h: .06, d: .03 }, LILAC),
      hewn({ x: .45, y: -.76, z: .575, w: .13, h: .13, d: .05 }, ['#8f7aa3', '#c3b3d1', '#c3b3d1']), turned(.62, -.76, .55, [[0, .05], [.07, .08], [.14, .05], [.15, .01]], INK));
    [0, 1, 2].forEach(i => bits.add(turned(.56 + i * .13, -.81, .63, [[0, .03], [.045, .055], [.09, .03]], i === 1 ? LILAC : PURPLE, 6, 0, i)));
    // Parcels on a low trolley, taped and labelled, and a bag on the roof with cut handles.
    const ty = FLOOR + .07;
    bits.add(hewn({ x: .24, y: ty, z: 1.0, w: .62, h: .03, d: .32 }, INK), ...[.02, .46].map(x => drum(x, FLOOR + .045, .985, .045, .03, STONE, 7, 1)),
      bar(vec(.54, ty + .02, .85), vec(.6, ty + .3, .85), .025, STONE), bar(vec(.54, ty + .02, .97), vec(.6, ty + .3, .97), .025, STONE), bar(vec(.6, ty + .3, .84), vec(.6, ty + .3, .98), .03, PURPLE));
    bits.add(hewn({ x: .1, y: ty + .03, z: .985, w: .27, h: .15, d: .25, cut: .008 }, LILAC, 3), hewn({ x: .1, y: ty + .032, z: 1.0, w: .05, h: .158, d: .28 }, PURPLE), hewn({ x: .19, y: ty + .07, z: 1.0, w: .06, h: .045, d: .02 }, INK),
      hewn({ x: .37, y: ty + .03, z: .97, w: .21, h: .11, d: .2, cut: .006 }, PURPLE, 2), hewn({ x: .37, y: ty + .032, z: .978, w: .035, h: .11, d: .21 }, LILAC), hewn({ x: .11, y: ty + .183, z: .94, w: .16, h: .08, d: .15 }, SLATE, 1));
    aloft.push(group(hewn({ x: .5, y: .55, z: .22, w: .36, h: .42, d: .24, top: 1.12, cut: .016 }, PURPLE, 4), ...[.2, .0].map(z => solid(loft([[-.11, .96], [-.07, 1.12], [.07, 1.12], [.11, .96]].map(([x, y]) => [vec(.5 + x, y, z), vec(.5 + x * .72, y - (y > 1 ? .035 : 0), z), vec(.5 + x * .72, y - (y > 1 ? .035 : 0), z - .02), vec(.5 + x, y, z - .02)])), INK)),
      cutout([[-.5, 0], [-.18, -.38], [.5, .5], [-.18, -.12]], .5, .73, .23, .16, .02, LILAC)));
    lamps.push(vec(-.3, .0, 1.1));
  }
  if (kind === 'app') { // a phone standing on its end
    const w = 1.28, h = 2.06, outline = (c: number, a: number, b: number): FlatPoint[] => [[-a + c, 0], [a - c, 0], [a, c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, c]];
    body.add(hewn({ x: 0, y: FLOOR, z: .62, w: 1.62, h: .09, d: .9, cut: .008 }, INK));
    body.add(cutout(outline(.17, w / 2, h), 0, FLOOR + .06, -.06, 1, .42, INK), cutout(outline(.13, w / 2 - .07, h - .14), 0, FLOOR + .13, .35, 1, .035, ['#8f7aa3', '#c3b3d1', '#e4dbec']));
    for (const [y, tall] of [[.36, .3], [.02, .15], [-.17, .15]]) body.add(hewn({ x: .65, y, z: .22, w: .07, h: tall, d: .13 }, tall > .2 ? PURPLE : SLATE));
    // The bar along the top, a picture, then two rows of three.
    front.add(hewn({ x: 0, y: .78, z: .41, w: .34, h: .08, d: .04 }, INK), drum(.1, .82, .41, .022, .01, PURPLE, 6));
    // Signal and battery, up in the corners.
    front.add(...[.03, .05, .07].map((up, i) => hewn({ x: -.42 + i * .04, y: .785, z: .4, w: .026, h: up, d: .03 }, INK)), hewn({ x: .37, y: .785, z: .4, w: .13, h: .065, d: .03 }, INK), hewn({ x: .355, y: .8, z: .405, w: .07, h: .035, d: .03 }, PURPLE), hewn({ x: .445, y: .803, z: .4, w: .02, h: .03, d: .03 }, INK));
    front.add(hewn({ x: 0, y: .2, z: .47, w: .96, h: .48, d: .09, cut: .03 }, PURPLE, 4));
    front.add(cutout([[0, 0], [.2, .22], [.33, .1], [.5, .3], [.78, 0]], -.42, .21, .49, 1, .025, ['#3b1591', '#4f1fc0', '#5f25d4']), drum(-.26, .55, .49, .07, .025, LILAC, 7));
    for (let i = 0; i < 6; i++) glass({ x: -.32 + i % 3 * .32, y: i < 3 ? -.14 : -.45, z: .48, w: .26, h: .26, d: .1, cut: .012 }, LILAC);
    // What is on them: play, a chart, more, a tick, a dial, a note.
    marks.add(
      cutout([[-.05, -.07], [.08, 0], [-.05, .07]], -.32, -.01, .49, 1, .03, PURPLE),
      group(...[.06, .1, .15].map((up, i) => hewn({ x: -.06 + i * .06, y: -.085, z: .52, w: .04, h: up, d: .03 }, i === 2 ? PURPLE : INK))),
      group(hewn({ x: .32, y: -.03, z: .52, w: .14, h: .04, d: .03 }, PURPLE), hewn({ x: .32, y: -.08, z: .52, w: .04, h: .14, d: .03 }, PURPLE)),
      cutout([[-.08, 0], [-.05, .035], [-.02, .0], [.07, .1], [.1, .07], [-.02, -.06]], -.33, -.33, .49, 1, .03, INK),
      group(drum(0, -.32, .49, .085, .02, PURPLE, 8, 1), drum(0, -.32, .5, .045, .025, LILAC, 8, 1)),
      group(...[0, 1, 2].map(i => line(.32 - i % 2 * .02, -.29 - i * .045, .52, .15 - i % 2 * .04, INK, .022))),
    );
    aloft.push(group(hewn({ x: .56, y: .92, z: .5, w: .23, h: .23, d: .12, cut: .02 }, PURPLE, 2), drum(.56, 1.035, .5, .045, .02, LILAC, 6)));
    // Not plugged in yet: a lead from the foot of the phone, in one curve over open ground, to a plug with two pins.
    const ground = (across: number, near: number, up = .016) => vec(across * Math.cos(REST_YAW) - near * Math.sin(REST_YAW), FLOOR + up, across * Math.sin(REST_YAW) + near * Math.cos(REST_YAW));
    const from = ground(-.9, .34, .045), to = ground(-1.22, .66, .06), bend = [ground(-.92, .66), ground(-1.3, .34)];
    const along = (t: number) => { const s = 1 - t; return from.clone().multiplyScalar(s ** 3).addScaledVector(bend[0], 3 * s * s * t).addScaledVector(bend[1], 3 * s * t * t).addScaledVector(to, t ** 3); };
    const lead = Array.from({ length: 11 }, (_, i) => along(i / 10)), ahead = to.clone().sub(along(.94)).setY(0).normalize(), by = (f: number, up = 0) => to.clone().addScaledVector(ahead, f).add(vec(0, up, 0));
    bits.add(...lead.slice(1).map((p, i) => bar(lead[i], p.clone().addScaledVector(p.clone().sub(lead[i]).normalize(), .008), .026, STONE)), bar(by(-.03), by(.05), .05, INK), bar(by(.04), by(.15), .115, PURPLE), ...[-.028, .028].map(up => bar(by(.14, up), by(.225, up), .022, flat('#ffffff'))));
    lamps.push(vec(0, .1, 1.1));
  }
  if (kind === 'planner') { // a room with its front open, and a grid to plan on
    body.add(hewn({ x: 0, y: FLOOR, z: .46, w: 2.0, h: .1, d: 1.24 }, INK));
    body.add(whole(hewn({ x: -.62, y: FLOOR + .02, z: .34, w: .66, h: 1.44, d: 1.0, cut: .05 }, LILAC, 3)), hewn({ x: .33, y: FLOOR, z: -.6, w: 1.3, h: 1.46, d: .08 }, INK));
    for (const z of [.38, -.52]) body.add(hewn({ x: .93, y: FLOOR, z, w: .07, h: 1.46, d: .07 }, INK));
    top.add(hewn({ x: 0, y: .37, z: .48, w: 2.06, h: .18, d: 1.26, top: .97 }, INK), hewn({ x: 0, y: .33, z: .45, w: 1.96, h: .05, d: 1.18 }, PURPLE));
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      glass({ x: -.13 + c * .305, y: -.95 + r * .325, z: -.57, w: .275, h: .295, d: .05 });
      if (r < 3) front.add(hewn({ x: -.13 + c * .305, y: FLOOR + .1, z: .4 - r * .32, w: .275, h: .012, d: .29 }, (c + r) % 2 ? LILAC : ['#8f7aa3', '#c3b3d1', '#e4dbec']));
    }
    // What has been placed so far: a cabinet, drawers with a lamp on, a rug, a plant.
    bits.add(hewn({ x: -.08, y: FLOOR + .11, z: -.2, w: .34, h: .84, d: .3, cut: .01 }, LILAC, 4), hewn({ x: -.075, y: FLOOR + .17, z: -.17, w: .015, h: .72, d: .02 }, INK), ...[-.12, -.03].map(x => hewn({ x, y: FLOOR + .48, z: -.16, w: .02, h: .1, d: .03 }, PURPLE)));
    bits.add(hewn({ x: .46, y: FLOOR + .11, z: -.12, w: .44, h: .42, d: .34, cut: .008 }, PURPLE, 1), ...[0, 1, 2].map(i => hewn({ x: .46, y: FLOOR + .2 + i * .13, z: -.09, w: .2, h: .028, d: .04 }, LILAC)));
    bits.add(...pot(.32, FLOOR + .53, -.24, LILAC), hewn({ x: .54, y: FLOOR + .53, z: -.26, w: .12, h: .02, d: .12 }, INK), hewn({ x: .54, y: FLOOR + .55, z: -.31, w: .02, h: .16, d: .02 }, INK));
    bits.add(hewn({ x: .54, y: FLOOR + .69, z: -.22, w: .2, h: .15, d: .2, top: .6 }, PURPLE));
    bits.add(hewn({ x: .32, y: FLOOR + .115, z: .34, w: .56, h: .02, d: .38 }, PURPLE), hewn({ x: .32, y: FLOOR + .125, z: .3, w: .44, h: .018, d: .28 }, ['#3b1591', '#8a55f5', '#b28dff']));
    // A low table on the rug with a cup on it, and the plan itself pinned up over the door.
    bits.add(hewn({ x: .34, y: FLOOR + .25, z: .26, w: .3, h: .03, d: .2 }, INK), ...[-.12, .12].map(dx => hewn({ x: .34 + dx, y: FLOOR + .14, z: .24, w: .03, h: .12, d: .15 }, INK)), turned(.4, FLOOR + .28, .16, [[0, .022], [.05, .034]], LILAC, 6));
    bits.add(hewn({ x: -.64, y: -.1, z: .42, w: .46, h: .32, d: .06 }, PURPLE), ...([[-.64, -.06, .36, .014], [-.64, .17, .36, .014], [-.7, .05, .2, .014], [-.82, -.06, .014, .24], [-.46, -.06, .014, .24], [-.6, -.06, .014, .12]] as const).map(([x, y, w, h]) => hewn({ x, y, z: .432, w, h, d: .03 }, LILAC)));
    // A tape measure's marks along the front edge.
    for (let i = 0; i < 7; i++) bits.add(hewn({ x: -.12 + i * .15, y: FLOOR + .03, z: .475, w: .018, h: i % 4 ? .035 : .06, d: .02 }, LILAC));
    // The crane. What hangs from it is the next piece, an armchair.
    const crane = group(bar(vec(-.18, .55, .0), vec(-.18, 1.38, .0), .09, PURPLE), bar(vec(-.4, 1.3, .0), vec(1.02, 1.3, .0), .075, PURPLE), bar(vec(-.18, 1.5, .0), vec(.5, 1.33, .0), .025, INK), bar(vec(-.18, 1.5, .0), vec(-.36, 1.33, .0), .025, INK),
      hewn({ x: -.18, y: 1.34, z: .06, w: .12, h: .18, d: .12, top: .6 }, PURPLE), hewn({ x: -.345, y: 1.12, z: .1, w: .14, h: .16, d: .18, cut: .01 }, INK));
    // The mast is a frame, not a plank.
    for (let i = 0; i < 4; i++) crane.add(bar(vec(-.215, .62 + i * .165, .05), vec(-.145, .74 + i * .165, .05), .018, ['#b28dff', '#b28dff', '#cdb5ff']));
    // A little low and to the right, so its top stays clear of the title.
    crane.position.set(.05, -.06, 0);
    rig.add(crane);
    const load = group(bar(vec(.26, 1.3, .0), vec(.26, 1.08, .0), .02, INK), hewn({ x: .26, y: .77, z: .14, w: .36, h: .12, d: .28 }, LILAC), hewn({ x: .26, y: .86, z: -.1, w: .36, h: .22, d: .08, lean: -.03, cut: .012 }, LILAC, 2),
      ...[-.17, .17].map(x => hewn({ x: .26 + x, y: .77, z: .16, w: .08, h: .2, d: .3 }, ['#8f7aa3', '#c3b3d1', '#f4f0fa'])), ...[-.14, .14].map(x => hewn({ x: .26 + x, y: .71, z: .12, w: .04, h: .06, d: .04 }, INK)));
    load.position.copy(crane.position);
    mover.add(load);
    lamps[0] = vec(.5, -.3, .1);
    lamps.push(vec(-.62, -.3, 1.2));
  }
  if (kind === 'renders') { // a building shaped like a camera
    plinth(2.08, .96);
    body.add(whole(hewn({ x: 0, y: FLOOR, z: .36, w: 1.96, h: 1.48, d: .96, cut: .08 }, LILAC, 3)));
    top.add(hewn({ x: 0, y: .38, z: .44, w: 2.04, h: .17, d: 1.12, top: .97 }, INK), hewn({ x: 0, y: .34, z: .42, w: 2.0, h: .05, d: 1.06 }, PURPLE));
    top.add(hewn({ x: .22, y: .55, z: .34, w: .74, h: .32, d: .74, top: .72, cut: .02 }, INK, 2));
    const x = .34, y = -.44;
    front.add(drum(x, y, .4, .52, .2, INK, 10, .94), drum(x, y, .58, .44, .1, PURPLE, 10, .9), drum(x, y, .66, .36, .03, INK, 10, 1));
    lit.add(drum(x, y, .67, .2, .025, GLOW, 6, 1)); dark.add(drum(x, y, .67, .2, .025, INK, 6, 1));
    // Six even blades around the hole.
    const p = (i: number, r: number, turn = 0): FlatPoint => [Math.cos(i / 6 * Math.PI * 2 + turn) * r, Math.sin(i / 6 * Math.PI * 2 + turn) * r];
    for (let i = 0; i < 6; i++) front.add(cutout([p(i, .335), p(i + 1, .335), p(i + 1, .14, .5), p(i, .14, .5)], x, y, .69, 1, .025, i % 2 ? PURPLE : ['#3b1591', '#4f1fc0', '#5f25d4']));
    // Marks to set the lens by.
    for (let i = 0; i < 20; i++) { const a = (i + .5) / 20 * Math.PI * 2, r = i % 5 ? .462 : .455, long = i % 5 ? .012 : .022, u = [Math.cos(a), Math.sin(a)], put = (s: number, t: number): FlatPoint => [u[0] * (r + s) - u[1] * t, u[1] * (r + s) + u[0] * t]; front.add(cutout([put(-long, -.007), put(long, -.007), put(long, .007), put(-long, .007)], x, y, .598, 1, .012, LILAC)); }
    corners(.98, 6);
    // Vents down the side wall, the finder, the dials, and a strap ring.
    bits.add(hewn({ x: 1.01, y: -.56, z: .04, w: .13, h: .62, d: .44 }, INK), ...[0, 1, 2, 3].map(i => hewn({ x: 1.02, y: -.49 + i * .135, z: .0, w: .13, h: .05, d: .36 }, STONE)));
    const finder = group(hewn({ x: .22, y: .62, z: .37, w: .36, h: .16, d: .06 }, SLATE), hewn({ x: .22, y: .645, z: .385, w: .28, h: .11, d: .05 }, LILAC), hewn({ x: .22, y: .87, z: .14, w: .3, h: .04, d: .26 }, SLATE));
    const dials = group(turned(-.72, .55, .12, [[0, .16], [.09, .16], [.1, .13]], SLATE, 9), turned(-.72, .64, .12, [[0, .09], [.06, .08]], PURPLE, 8), turned(-.33, .55, .1, [[0, .11], [.12, .11], [.13, .08]], PURPLE, 9), hewn({ x: -.33, y: .68, z: .18, w: .02, h: .012, d: .1 }, LILAC));
    bits.add(cutout([[0, 0], [.03, -.01], [.12, .12], [.1, .14]], x - .27, y + .1, .72, 1, .01, LILAC), cutout([[0, 0], [.03, -.01], [.055, .035], [.03, .045]], x - .3, y + .03, .72, 1, .01, LILAC));
    // Knurls round the dials, and the shoe on top for a flash.
    for (let i = 0; i < 5; i++) dials.add(hewn({ x: -.72 + (i - 2) * .062, y: .565, z: .285 - Math.abs(i - 2) * .018, w: .016, h: .06, d: .02 }, STONE));
    for (const dx of [-.11, .11]) finder.add(hewn({ x: .22 + dx, y: .91, z: .13, w: .035, h: .03, d: .22 }, STONE));
    aloft.push(dials, finder);
    // The thing having its picture taken: a cut vase on a plinth, below the lens, with a paper sweep behind it.
    bits.add(hewn({ x: .46, y: FLOOR, z: 1.5, w: .5, h: .022, d: .44 }, STONE), hewn({ x: .46, y: FLOOR, z: 1.09, w: .5, h: .25, d: .02, lean: -.05 }, STONE));
    bits.add(hewn({ x: .46, y: FLOOR, z: 1.44, w: .34, h: .11, d: .3, cut: .006 }, LILAC), turned(.46, FLOOR + .11, 1.3, [[0, .05], [.07, .095], [.13, .045], [.17, .06]], PURPLE, 7));
  }
  if (kind === 'other') { // a small house with a round window and a telescope: we look first
    plinth(1.76, 1.08);
    body.add(whole(hewn({ x: 0, y: FLOOR, z: .36, w: 1.6, h: 1.27, d: 1.08, cut: .08 }, LILAC, 3)));
    const eave = vec(0, .15, .72), deck = vec(0, .5, .22);
    top.add(solid(loft([quad(0, .08, .7, 1.82, 1.76), quad(0, .16, .72, 1.84, 1.8), quad(0, .5, .24, 1.3, .86)]), INK), ...tiles(eave, deck, 1.8, 1.28, 2, 8));
    top.add(hewn({ x: 0, y: .49, z: .28, w: 1.4, h: .05, d: .94 }, PURPLE));
    const x = .34, y = -.58;
    front.add(drum(x, y, .4, .34, .14, INK, 8, .94), ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return hewn({ x: x + Math.cos(a) * .3, y: y + Math.sin(a) * .3 - .012, z: .552, w: .024, h: .024, d: .02 }, LILAC); }));
    corners(.8, 6);
    lit.add(drum(x, y, .5, .26, .06, GLOW, 8, 1)); dark.add(drum(x, y, .5, .26, .06, DUSK, 8, 1));
    front.add(hewn({ x, y: y - .26, z: .59, w: .035, h: .52, d: .03 }, INK), hewn({ x, y: y - .017, z: .59, w: .52, h: .035, d: .03 }, INK));
    side(.81, -.66, .0, .44, .4);
    // Boards across the deck.
    for (let i = 0; i < 3; i++) top.add(hewn({ x: 0, y: .532, z: .12 - i * .2, w: 1.38, h: .01, d: .02 }, ['#3b1591', '#3b1591', '#4f1fc0']));
    // The telescope on its three legs, looking at four cut stars.
    const eye = vec(-.16, 1.06, .1), far = vec(.86, 1.42, .16), barrel = (t: number, r: number) => {
      const c = eye.clone().lerp(far, t), u = vec(-.33, .94, 0), v = vec(0, 0, 1);
      return Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * Math.PI * 2; return c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r); });
    };
    rig.add(solid(loft([barrel(-.02, .045), barrel(.14, .055)]), LILAC), solid(loft([barrel(.12, .085), barrel(.5, .1)]), INK), solid(loft([barrel(.48, .13), barrel(1, .16)]), PURPLE), solid(loft([barrel(.98, .175), barrel(1.06, .175)]), GRASS));
    for (const [a, b] of [[.0, .44], [.62, .36], [.2, -.32]]) rig.add(bar(vec(.3, 1.2, .12), vec(a, .54, b), .045, SLATE));
    for (const [a, b, s] of [[.12, 1.6, .075], [1.08, 1.68, .06], [1.4, .95, .055]] as const) sky.add(cutout(Array.from({ length: 8 }, (_, k) => { const t = k / 8 * Math.PI * 2, r = k % 2 ? .36 : 1; return [Math.cos(t) * r, Math.sin(t) * r] as const; }), a, b, -.3, s, .04, PURPLE));
    // The moon it is pointed at.
    sky.add(solid(loft(Array.from({ length: 9 }, (_, i) => {
      const t = (62 + i * 29.5) / 180 * Math.PI, fat = .012 + .062 * Math.sin(i / 8 * Math.PI), at = (r: number, z: number) => vec(1.38 + Math.cos(t) * r, 1.5 + Math.sin(t) * r, -.3 + z);
      return [at(.17, 0), at(.17 - fat, fat * .8), at(.17 - fat * 2, 0), at(.17 - fat, -fat * .8)];
    })), ['#8a55f5', '#b28dff', '#d9c8ff']));
    // A chest, still shut, and the plan of the sky rolled up in front of it: round ends and a band.
    const ry = FLOOR + .05, rz = 1.13, tube = (x0: number, x1: number, r: number, ramp: Ramp) => solid(loft([x0, x1].map(x => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return vec(x, ry + Math.cos(a) * r, rz + Math.sin(a) * r); }))), ramp);
    bits.add(tube(.33, .66, .05, LILAC), tube(.47, .525, .056, PURPLE), tube(.658, .663, .034, INK), tube(.66, .667, .018, LILAC));
    bits.add(hewn({ x: .44, y: FLOOR, z: .92, w: .36, h: .2, d: .26, cut: .008 }, PURPLE, 1), solid(loft([-.19, .19].map(a => ([[.14, 0], [.14, .05], [.06, .1], [-.06, .1], [-.14, .05], [-.14, 0]] as const).map(([d, up]) => vec(.44 + a, FLOOR + .2 + up, .79 + d)))), INK),
      hewn({ x: .44, y: FLOOR + .15, z: .94, w: .07, h: .09, d: .04 }, LILAC), ...[-.13, .13].map(a => hewn({ x: .44 + a, y: FLOOR, z: .925, w: .035, h: .2, d: .27 }, INK)));
    lamps[0] = vec(.34, -.5, 1.1);
  }
  return { body, top, front, bits, lit, dark, mover, lamps, roof, aloft, rig, sky, marks };
}

/** The door and what is behind it. The door hangs on its left edge, so it can open. It comes in bands, from the top down, which are painted one after the other. */
export const BANDS = 8;
export function doorway(kind: Kind) {
  const { x, z, w, h, up: lift = 0 } = SITE[kind].door, foot = FLOOR + lift, panel = ['#3b1591', '#5f25d4', '#8a55f5'] as const;
  const frame = group(hewn({ x, y: foot, z: z + .07, w: w + .11, h: h + .06, d: .1 }, INK));
  // Through the gap: a floor, a lamp on its cord and a picture on the wall.
  const cord = x + w * .1, top = foot + h;
  const light = group(plain(hewn({ x, y: foot + .05, z: z + .078, w, h: h - .05, d: .02 }, flat('#ffe4cc'))),
    // What the lamp throws down the wall.
    plain(cutout([[-.045, 0], [.045, 0], [w * .4, -(h * .6)], [-w * .4, -(h * .6)]], cord, top - h * .27, z + .07, 1, .0095, flat('#fff3e6'))),
    hewn({ x, y: foot + .05, z: z + .081, w, h: h * .13, d: .01 }, ['#c98f76', '#dba98c', '#ecb394']), hewn({ x: cord, y: top - h * .2, z: z + .082, w: .012, h: h * .2, d: .01 }, INK), hewn({ x: cord, y: top - h * .27, z: z + .084, w: .1, h: h * .08, d: .012, top: .45 }, PURPLE),
    hewn({ x: x + w * .3, y: foot + h * .42, z: z + .082, w: w * .24, h: h * .2, d: .01 }, INK), hewn({ x: x + w * .3, y: foot + h * .45, z: z + .084, w: w * .15, h: h * .14, d: .01 }, STONE));
  const slab = group(hewn({ x: w / 2, y: foot + .04, z: .05, w, h: h - .04, d: .05, cut: .012 }, PURPLE, 2),
    ...[.12, .54].map(up => hewn({ x: w / 2, y: foot + .04 + h * up, z: .065, w: w * .62, h: h * .33, d: .03 }, panel)),
    turned(w * .87, foot + h * .46, .085, [[0, .02], [.03, .032], [.06, .02]], LILAC));
  const from = foot + .04, tall = (h - .04) / BANDS;
  const leaf: Object3D = group(...Array.from({ length: BANDS }, (_, i) => { const n = BANDS - 1 - i, low = from + n * tall, high = low + tall; return carve(slab, [...(n ? [[vec(0, 1, 0), low - .003] as const] : []), ...(i ? [[vec(0, -1, 0), -high] as const] : [])], '#5f25d4'); }));
  leaf.position.set(x - w / 2, 0, z + .08);
  return { frame, light, leaf };
}
