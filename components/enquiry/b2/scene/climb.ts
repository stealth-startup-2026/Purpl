import { vec } from '@/components/team/headKit';
import type { Kind } from '../sentence';
import { SITE } from './buildings';
import { FLOOR, LILAC, PURPLE, bar, group } from './kit';
import { smooth, type Move } from './motion';

/** The way up onto each building, and when everything on it happens. The ladder is always there first, and stays as long as he is up. */
type Ladder = {
  x: number; half: number;
  /** How far forward its foot stands and its top rests, and how high that is. */
  foot: number; top: readonly [number, number];
  /** Height of the first rung, the gap between them, and how many. */
  first: number; gap: number; rungs: number;
  /** Which step he stops on. One more than there are rungs is the roof. */
  last: number;
  /** Where he walks from the top, before the place he works at. */
  over: readonly (readonly [number, number, number])[];
};
const against = (x: number, foot: number, top: readonly [number, number], rungs: number, over: Ladder['over']): Ladder => {
  const gap = (top[0] - FLOOR) / (rungs + 1);
  return { x, half: .1, foot, top, first: gap, gap, rungs, last: rungs + 1, over };
};
export const LADDER: Record<Kind, Ladder> = {
  // Along the lowest row of tiles, and up to the ridge only once he is past the window in the roof.
  website: against(-.76, .95, [.48, .77], 5, [[-.76, .63, .56], [.06, .63, .56], [.06, .94, .15]]),
  store: against(-.87, .72, [.55, .51], 5, [[-.88, .55, .3], [.74, .55, .3]]),
  app: { x: -.9, half: .2, foot: .2, top: [1.02, .1], first: .22, gap: .27, rungs: 7, last: 4, over: [] },
  planner: against(-.9, .68, [.55, .51], 5, [[-.9, .55, .3], [.68, .55, .3]]),
  renders: against(-.91, .66, [.55, .47], 5, [[-.92, .55, .3], [-.4, .55, .42], [.6, .55, .42]]),
  other: against(-.75, .97, [.18, .78], 4, [[-.74, .33, .56]]),
};

/** Between the pale walls and the dark trees, so the rails show on both. */
const RAIL = ['#5f5378', '#8f80ad', '#b3a4cc'] as const;
/** Set up where it stands, facing the visitor. */
export function ladder(kind: Kind) {
  const { x, half, foot, top: [y, z], first, gap, rungs } = LADDER[kind], thick = kind === 'app' ? .045 : .04, at = (up: number) => foot + (z - foot) * (up - FLOOR) / (y - FLOOR);
  const rails = [-half, half].map(dx => bar(vec(x + dx, FLOOR, foot), vec(x + dx, y, z), thick, RAIL));
  return { rails, rungs: group(...Array.from({ length: rungs }, (_, i) => { const up = FLOOR + first + i * gap; return bar(vec(x - half, up, at(up)), vec(x + half, up, at(up)), .036, kind === 'app' ? LILAC : PURPLE); })) };
}
/** Where his feet are after so many steps: 0 is the ground, a whole number is a rung, and in between he is on his way to the next. */
export function onLadder(kind: Kind, level: number) {
  const { x, foot, top: [y, z], first, gap } = LADDER[kind], whole = Math.floor(level), high = (step: number) => step ? first + gap * (step - 1) + .02 : 0;
  const up = high(whole) + (high(whole + 1) - high(whole)) * smooth(Math.min(1, (level - whole) * 1.6));
  return vec(kind === 'app' ? SITE.app.jaden.x : x, FLOOR + up, foot + (z - foot) * up / (y - FLOOR) + .094 + .06 * Math.max(0, 1 - level));
}

/** When things happen, in the building's own time. Everything after `place` counts from the moment he is where he works. */
export const TIMES = (kind: Kind) => {
  const app = kind === 'app', { over } = LADDER[kind], { x, y, z } = SITE[kind].jaden;
  // On the app he stops part of the way up.
  const leave = app ? 1.0 : 1.17, swing = app ? 1.14 : 1.32, stood = app ? 1.36 : 1.5, up = app ? 1.44 : 1.6, top = up + (app ? .42 : .55);
  const walk = [...over, [x, y, z] as const], far = walk.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - walk[i][0], p[1] - walk[i][1], p[2] - walk[i][2]), .25), pace = Math.min(.36, far / 4.6) / far;
  const place = top + (app ? .16 : far * pace);
  return { leave, swing, stood, up, top, pace, place, hits: [place + .06, place + .22, place + .38] as const };
};
/** Violet pulls his brush down once for the upper half of the door and once for the lower, then leaves. On the app he waits until Jaden is up the ladder he has to pass. */
export const STROKES = [.62, .86] as const, PAINTED = (kind: Kind) => kind === 'app' ? 1.62 : 1.12;
/** The first course is set down by Kevin, and Jaden knocks in the other two. */
export const COURSES = [.3, .56, .82] as const;

/** Slid out along the ground from its foot, clear of the paint and the mallet, and left there until the roof is on. Then it is swung up about its foot. The one for the app is too long to lie in front, so it lies beside the phone and is pulled up towards him. Takes plain time. */
export const swingUp = (kind: Kind, from: number): Move => {
  const { x, foot, top: [y, z] } = LADDER[kind], { swing, stood } = TIMES(kind), lean = Math.atan2(foot - z, y - FLOOR), at = vec(x, FLOOR, foot), app = kind === 'app';
  return (node, t) => {
    const seconds = t * (stood - from), q = Math.max(0, Math.min(1, (seconds - (swing - from)) / (stood - swing))), flat = 1 - q * q * (2 - q);
    // It turns to point straight at the visitor as it leaves the ground, so it never swings across the name, and square to the wall only at the end.
    const turn = app ? -.06 * flat : (.2 + .32 * smooth(Math.min(1, (1 - flat) / .3))) * Math.min(1, flat / .3);
    node.rotation.set(app ? (lean - Math.PI / 2) * flat : (Math.PI / 2 + lean) * flat, turn, 0, 'YXZ');
    node.scale.y = Math.max(.02, smooth(Math.min(1, seconds / .25)));
    node.position.copy(at).sub(at.clone().multiply(node.scale).applyEuler(node.rotation));
    node.position.y += (app ? .11 : .034) * flat;
  };
};
