import type { Object3D } from 'three';
import { FLOOR } from './kit';

/** Shows a part at t, from 0 (away) to 1 (in place). Slides and scales only: the shading is fixed when a part is made. */
export type Move = (node: Object3D, t: number) => void;
/** Stretches something standing on the ground, keeping its foot where it is. */
const stretch = (node: Object3D, by: number) => { node.scale.y = by; node.position.y = (1 - by) * FLOOR; };
/** Comes up out of the ground, stretches a touch too tall, and settles. */
export const rise = (height: number): Move => (node, t) => {
  if (t > 1) stretch(node, 1 + (t - 1) * .8);
  else { node.scale.y = 1; node.position.y = -height * (1 - t); }
};
/** Set down from just above, like a course of bricks. */
export const lay: Move = (node, t) => { node.position.y = .05 * (1 - t * t); };
/** Let down a little way from above, or moved in from one side, to where it is fixed. */
export const lower = (x: number, y: number): Move => (node, t) => { node.position.set(x * (1 - t), y * (1 - t), 0); };
/** The same from close above: a row of tiles. Any higher and it would cross the title. */
export const tile: Move = (node, t) => { node.position.y = .045 * (1 - t * t); };
/** Raised from its own foot, like a roof frame. It never stands taller than it will, so it stays clear of the title. */
export const raise = (foot: number): Move => (node, t) => { const high = Math.max(Math.min(t, 1), .02); node.scale.y = high; node.position.y = foot * (1 - high); };
/** Comes forward out of the wall it is fixed to. */
export const unfold = (wall: number): Move => (node, t) => {
  node.scale.z = Math.max(t, .001);
  node.position.z = wall * (1 - node.scale.z);
};
/** Grows from a point of its own. */
export const grow = (x: number, y: number, z: number): Move => (node, t) => {
  const size = Math.max(t, .001);
  node.scale.setScalar(size);
  node.position.set(x * (1 - size), y * (1 - size), z * (1 - size));
};
/** Arrives, goes a few hundredths past, and comes back. The end is always exactly 1. */
export const settle = (t: number) => { const back = t - 1; return 1 + 2.3 * back ** 3 + 1.3 * back ** 2; };
/** Starts and ends gently. */
export const smooth = (t: number) => t * t * (3 - 2 * t);
/** The rock's own cracks open first, for this many seconds, and only then do its pieces go. */
export const CRACK = .4;
/** How long a piece is on its way, and how much of that it spends slumping flat. */
export const GO = .5, SLUMP = .35;
/**
 * One piece of a broken rock. The cracks open while it still stands where it
 * was, as tall as it was. Then it goes to its place, and slumps only as it
 * lands, where a finished step takes over from it. Takes plain time.
 */
export const shard = (away: readonly [number, number], go: readonly [number, number], wait: number, flat: number): Move => (node, t) => {
  const seconds = t * (CRACK + wait + GO), crack = smooth(Math.min(1, seconds / .26)), moved = smooth(Math.min(1, Math.max(0, (seconds - CRACK - wait) / GO))), slump = smooth(Math.min(1, Math.max(0, (seconds - CRACK - wait - GO * (1 - SLUMP)) / (GO * SLUMP))));
  const high = 1 - (1 - flat) * slump;
  node.scale.y = high;
  node.position.set(go[0] * moved + away[0] * crack * (1 - moved), FLOOR * (1 - high) + .12 * Math.sin(moved * Math.PI), go[1] * moved + away[1] * crack * (1 - moved));
  if (t >= 1) node.visible = false;
};
/** An arm with a tool in it: back and up before each hit, down on it, then at rest. The hits are times, like `t`. */
export const strike = (t: number, hits: readonly number[]) => {
  for (const hit of hits) {
    const d = t - hit;
    if (d > -.2 && d <= -.05) return -.95 * smooth((d + .2) / .15);
    if (d > -.05 && d <= 0) return -.95 + 1.75 * (d + .05) / .05;
    if (d > 0 && d < .13) return .8 * (1 - smooth(d / .13));
  }
  return 0;
};
/** How far down the door a brush is, from 0 at the top to 1 at the foot: half of it with each stroke. */
const WET = .06, PULL = .16;
export const brush = (t: number, starts: readonly number[]) => starts.reduce((sum, start) => sum + Math.min(1, Math.max(0, (t - start - WET) / PULL)) / starts.length, 0);
/** And when it gets to a place that far down. */
export const wetAt = (down: number, starts: readonly number[]) => { const n = Math.min(starts.length - 1, Math.floor(down * starts.length)); return starts[n] + WET + PULL * (down * starts.length - n); };
/** Two moves at once. */
export const both = (a: (t: number) => number, foot: number): Move => (node, t) => { raise(foot)(node, t); node.position.x = a(t); };
/** Turns a thing about one point of its own, like a board on a nail. */
export const hang = (node: Object3D, x: number, y: number, by: number) => {
  const cos = Math.cos(by), sin = Math.sin(by);
  node.rotation.z = by;
  node.position.set(x - x * cos + y * sin, y - x * sin - y * cos, 0);
};
/** A swing that dies away: 1 at the start, exactly 0 from t = 1. */
export const ring = (t: number, swings: number) => t >= 1 ? 0 : Math.cos(t * swings * Math.PI * 2) * (1 - t) ** 2;
export type Glide = { now: number; speed: number };
/** One critically damped step: no overshoot, there in about half a second. True while it is still on its way. */
export function towards(it: Glide, to: number, seconds: number, pace = 11) {
  if (it.now === to && !it.speed) return false;
  const gap = it.now - to, push = (it.speed + pace * gap) * seconds, fade = Math.exp(-pace * seconds);
  it.now = to + (gap + push) * fade;
  it.speed = (it.speed - pace * push) * fade;
  if (Math.abs(it.now - to) < .002 && Math.abs(it.speed) < .02) Object.assign(it, { now: to, speed: 0 });
  return true;
}
