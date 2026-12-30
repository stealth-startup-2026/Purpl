import * as THREE from 'three';
import * as heads from '@/components/team/heads';
import { vec, type Ramp } from '@/components/team/headKit';
import type { Kind } from '../sentence';
import { SITE } from './buildings';
import { mallet } from './things';
import { DUSK, FLOOR, GLOW, INK, LILAC, PURPLE, STONE, bake, bar, drum, group, hewn, turned } from './kit';

export const NAMES = ['violet', 'jaden', 'kevin'] as const;
export type Name = (typeof NAMES)[number];
/** Facing the visitor: undoes the turn of the place. */
export const TO_YOU = .4;
/** `sit` on a ridge, `look` with no tools, `hold` a rail, `reach` for what hangs beside him, `wave` with the tools down. */
export type Manner = { sit?: boolean; look?: boolean; hold?: boolean; reach?: boolean; wave?: boolean; busy?: boolean; /** Both hands on a ladder, his hammer on his belt. */ climb?: boolean; /** The brush held up to the sign. */ raised?: boolean; /** The mallet for the rock, the brush in his other hand. */ mallet?: boolean; /** Seen from behind too, so nothing of him is left out. */ back?: boolean; /** What it is all for, which decides what Kevin brings. */ kind?: Kind };
export type Pose = { x: number; y: number; z: number; turn: number } & Manner;

const SIZE = .135;
/** The heads' black shirt is too dark for this ground, so every step of it goes a step lighter. */
const SHIRT: Ramp = ['#0b0a12', '#1d1b27', '#3d3a4e'];
const LIGHTER: Ramp = ['#2b2838', '#454158', '#6a647f'];
const LEGS: Ramp = ['#1d1b27', '#3d3a4e', '#5b566f'];
/** Jaden works on dark roofs, so his trousers are pale. */
const PALE: Ramp = ['#7f7597', '#a79cbc', '#d0c6de'];
const SHOE: Ramp = ['#8f7aa3', '#c3b3d1', '#ffffff'];
const steps = ([a, b, c]: Ramp) => {
  const [dark, mid, light] = [a, b, c].map(hex => new THREE.Color(hex));
  return [dark, dark.clone().lerp(mid, .45), mid, mid.clone().lerp(light, .45), light];
};

/** The eyes are painted on 1024 pixels for the big heads. Here they are a few pixels wide, so a small copy will do. */
function shrinkEyes(head: THREE.Object3D) {
  head.traverse(part => {
    const material = (part as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined, big = material?.map;
    if (!material || !big) return;
    const small = document.createElement('canvas');
    small.width = small.height = 128;
    small.getContext('2d')?.drawImage(big.image as HTMLCanvasElement, 0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(small);
    texture.colorSpace = THREE.SRGBColorSpace;
    material.map = texture;
    big.dispose();
    (big.image as HTMLCanvasElement).width = 0;
  });
}
const SKIN: Record<Name, Ramp> = { violet: ['#8f5844', '#cf9470', '#f3c49b'], jaden: ['#bd8070', '#e9b99c', '#ffe0c4'], kevin: ['#b87862', '#ecb394', '#ffdcc0'] };

/** What Kevin has brought: the next piece of whatever is being made. The foot of it is at y, the front at z. */
const brought = (kind: Kind | undefined, x: number, y: number, z: number): THREE.Object3D[] => {
  const block = (dx: number, dy: number, dz: number, w: number, h: number, d: number, ramp: Ramp, cut = 0) => hewn({ x: x + dx, y: y + dy, z: z + dz, w, h, d, cut }, ramp, 2);
  if (kind === 'website') return [block(0, 0, 0, .27, .22, .05, INK), ...[-.058, .058].map(dx => block(dx, .025, .006, .095, .17, .05, GLOW)), block(0, .1, .01, .22, .02, .05, INK)]; // a window
  if (kind === 'app') return [block(0, 0, 0, .23, .23, .08, PURPLE, .014), block(0, .095, .02, .13, .04, .08, LILAC), block(0, .05, .02, .04, .13, .08, LILAC)]; // a button
  if (kind === 'planner') return [block(0, .15, 0, .26, .04, .2, LILAC, .004), ...[-.1, .1].flatMap(dx => [0, -.15].map(dz => block(dx, 0, dz - .01, .035, .15, .035, PURPLE)))]; // a stool
  if (kind === 'renders') return [turned(x, y, z - .1, [[0, .06], [.07, .115], [.15, .06], [.2, .075]], LILAC, 7), turned(x, y + .07, z - .1, [[0, .118], [.03, .1]], PURPLE, 7)]; // the next vase
  if (kind === 'other') return [turned(x, y, z - .1, [[0, .075], [.03, .07]], INK, 7), turned(x, y + .02, z - .1, [[0, .05], [.045, .118], [.125, .118], [.19, .04]], PURPLE, 7), drum(x + .02, y + .12, z - .002, .035, .02, LILAC, 5), bar(vec(x - .14, y + .09, z - .1), vec(x + .14, y + .15, z - .1), .022, LILAC)]; // a globe
  return [block(0, 0, 0, .26, .17, .18, LILAC, .006), block(0, .002, .014, .045, .18, .208, PURPLE), block(0, .002, -.068, .272, .18, .045, PURPLE), ...[-1, 1].map(s => bar(vec(x, y + .185, z - .085), vec(x + s * .07, y + .225, z - .085), .034, PURPLE))]; // a parcel, its ribbon run right round
};
/** What each of them is holding while they work. */
const tools: Record<Name, (kind?: Kind) => THREE.Object3D[]> = {
  violet: () => [bar(vec(.2, .32, .1), vec(.23, .56, .17), .025, LILAC), hewn({ x: .235, y: .56, z: .2, w: .09, h: .08, d: .05 }, PURPLE)], // a brush, wet with the sign's paint
  jaden: () => [bar(vec(.19, .3, .12), vec(.24, .52, .2), .028, LILAC), hewn({ x: .245, y: .5, z: .27, w: .07, h: .07, d: .16 }, DUSK)], // a hammer
  kevin: kind => brought(kind, 0, .22, .29),
};
/** The same things once they are put down: in the other hand, or on the ground. */
const lowered: Record<Name, (kind?: Kind) => THREE.Object3D[]> = {
  violet: () => [bar(vec(.19, .19, .06), vec(.21, .02, .13), .025, LILAC), hewn({ x: .213, y: -.01 + .0, z: .16, w: .08, h: .07, d: .05 }, PURPLE)],
  jaden: () => [bar(vec(-.19, .19, .06), vec(-.2, .03, .12), .028, LILAC), hewn({ x: -.2, y: .0, z: .2, w: .07, h: .07, d: .16 }, DUSK)],
  kevin: () => [],
};
/** His hammer on his belt, when both hands are wanted for something else. */
const belted = () => [bar(vec(.15, .2, -.02), vec(.155, .03, -.0), .028, LILAC), hewn({ x: .15, y: .19, z: .05, w: .06, h: .06, d: .14 }, DUSK)];
/** Where what Kevin holds goes when he puts it down, and how far that is from his hands. */
const DOWN = vec(-.3, 0, .1);
export const FROM_HANDS = vec(0, .22, .29).sub(DOWN);
/**
 * One founder: Jaden's head on a small cut body, made around the feet.
 * `head` and `arm` turn on their own. The body is baked, whole, because it can face any way.
 */
export function founder(name: Name, { sit, busy, look, hold, reach, wave, climb, raised, mallet: smash, back, kind }: Manner) {
  const round = climb || raised || smash || back ? Math.PI : 1.15;
  const bust = heads[name](), from = steps(SHIRT), to = steps(LIGHTER);
  shrinkEyes(bust);
  const lift = sit ? -.16 : 0, legs = name === 'jaden' ? PALE : LEGS;
  bust.scale.setScalar(SIZE);
  bust.position.y = .27 + 2.05 * SIZE + lift;
  const head = bake(group(bust), [(_, __, colour) => {
    const step = from.findIndex(tone => Math.abs(tone.r - colour.r) + Math.abs(tone.g - colour.g) + Math.abs(tone.b - colour.b) < 1e-4);
    if (step >= 0) colour.copy(to[step]);
  }], round);
  // Arms: one down, or both round a parcel, or one up holding a tool, or one up to wave.
  const shoulder = (side: number) => vec(side * .112, .322 + lift, -.005);
  const limb = (side: number, hand: THREE.Vector3, elbow = vec(side * .178, .245, hand.z * .4), palm = .06) => {
    const top = shoulder(side), bend = elbow.clone().add(vec(0, lift, 0)), wrist = hand.clone().add(vec(0, lift, 0));
    // Each half runs on a little past the elbow, so there is never a gap in the sleeve.
    const past = (from: THREE.Vector3, to: THREE.Vector3) => to.clone().addScaledVector(to.clone().sub(from).normalize(), .026);
    return [bar(top, past(top, bend), .078, LIGHTER), bar(past(wrist, bend), wrist, .064, LIGHTER), hewn({ x: hand.x, y: hand.y + lift - .03, z: hand.z + .035, w: palm, h: palm * (wave ? 1.3 : 1), d: .06 }, SKIN[name])];
  };
  const thumb = (side: number, x: number, y: number) => bar(vec(side * (x - .02), y + lift - .01, .08), vec(side * (x - .068), y + lift + .03, .08), .026, SKIN[name]);
  const down = (side: number) => climb ? limb(side, vec(side * .11, side < 0 ? .42 : .52, .17), vec(side * .19, .33, .09)) : side < 0 && hold ? limb(-1, vec(-.2, .4, -.06), vec(-.21, .27, -.02)) : side < 0 && reach ? limb(-1, vec(-.27, .3, .06), vec(-.19, .27, .03)) : limb(side, vec(side * .19, .15, .05));
  const parcel = busy && !wave && name === 'kevin', side = wave && (name === 'violet' || look) ? -1 : 1;
  const swung = () => { const it = mallet(); it.rotation.x = .3; it.position.set(.23, .27, .11); return [it]; };
  const held = climb ? (name === 'jaden' ? belted() : []) : !busy ? [] : smash ? swung() : raised ? [bar(vec(.19, .44, .18), vec(.2, .8, .25), .025, LILAC), hewn({ x: .2, y: .79, z: .28, w: .09, h: .08, d: .05 }, PURPLE)] : !wave ? name === 'kevin' ? [] : tools[name](kind) : hold || reach || sit ? belted() : lowered[name](kind);
  if (lift) held.forEach(tool => { tool.position.y += lift; });
  const moving = parcel ? [...limb(-1, vec(-.13, .26, .2)), ...limb(1, vec(.13, .26, .2)), ...held]
    // Kevin's is close in, between the building and the letterbox, where there is dark ground behind it. All three wave with an open hand: a thumb out to the side.
    : wave ? name === 'kevin' ? [...limb(1, vec(.225, .56, .07), vec(.225, .345, .03), .08), thumb(1, .225, .56)] : [...limb(side, vec(side * .275, .49, .07), vec(side * .215, .305, .03), .075), thumb(side, .275, .49)]
      : climb ? down(1) : raised ? [...limb(1, vec(.19, .47, .17), vec(.2, .37, .07)), ...held] : busy ? [...limb(1, vec(.22, .33, .13)), ...held] : down(1);
  // What each of them wears for the job: an apron with paint on it, a tool belt, a pencil in a pocket.
  const wear = name === 'violet' ? [hewn({ x: 0, y: .1 + lift, z: .088, w: .16, h: .2, d: .03 }, STONE), hewn({ x: 0, y: .3 + lift, z: .083, w: .09, h: .035, d: .02 }, STONE), hewn({ x: -.03, y: .15 + lift, z: .092, w: .035, h: .03, d: .02 }, PURPLE), hewn({ x: .035, y: .23 + lift, z: .092, w: .022, h: .022, d: .02 }, PURPLE)]
    : name === 'jaden' ? (sit ? [] : [-.085, .085].flatMap(dx => [hewn({ x: dx, y: .14 + lift, z: .1, w: .06, h: .07, d: .05 }, PURPLE)])).concat(hewn({ x: 0, y: .186 + lift, z: .084, w: .04, h: .028, d: .02 }, LILAC))
    : [hewn({ x: .06, y: .255 + lift, z: .083, w: .055, h: .05, d: .02 }, LEGS), hewn({ x: .07, y: .28 + lift, z: .088, w: .012, h: .06, d: .015 }, PURPLE)];
  const body = group(
    ...wear,
    hewn({ x: 0, y: .19 + lift, z: .07, w: .24, h: .15, d: .14, top: 1.12 }, LIGHTER), hewn({ x: 0, y: .185 + lift, z: .075, w: .245, h: .03, d: .15 }, INK),
    // Sitting: knees up and apart, shins down, shoes flat on the slope of the roof.
    ...[-1, 1].flatMap(s => sit
      ? [bar(vec(s * .05, .06, -.01), vec(s * .12, .13, .22), .1, legs), bar(vec(s * .12, .16, .2), vec(s * .115, -.07, .32), .085, legs), bar(vec(s * .115, -.075, .28), vec(s * .125, -.185, .44), .085, SHOE)]
      : [hewn({ x: s * .066, y: .03, z: .06, w: .1, h: .17, d: .12 }, legs), hewn({ x: s * .066, y: 0, z: .1, w: .11, h: .05, d: .19 }, SHOE)]),
    ...(parcel ? [] : down(-side)), ...(wave || climb ? held : []), ...(smash ? [bar(vec(-.19, .19, .06), vec(-.21, .02, .13), .025, LILAC), hewn({ x: -.213, y: -.01, z: .16, w: .08, h: .07, d: .05 }, PURPLE)] : []));
  const hinge = parcel ? vec(0, .322 + lift, 0) : shoulder(side), swing = bake(group(...moving), undefined, round), arm = group(swing);
  // What Kevin carries is on its own in his hands, so one thing can go before the next one comes.
  const load = parcel ? group(bake(group(...tools.kevin(kind)), undefined, round)) : undefined;
  if (load) swing.add(load);
  swing.position.copy(hinge).negate();
  arm.position.copy(hinge);
  // On the ground beside him, on its own, so it can be seen going down.
  const put = wave && busy && name === 'kevin' ? group(bake(group(...brought(kind, DOWN.x + (kind === 'renders' ? .03 : 0), DOWN.y, DOWN.z)), undefined, round)) : undefined;
  return { head, body: bake(body, undefined, round), arm, hinge, side, put, load };
}

/** Inside the string, before there is anything to build. */
const WAITING: Record<Name, Pose> = {
  violet: { x: -.52, y: FLOOR, z: .22, turn: TO_YOU + .12 }, jaden: { x: 0, y: FLOOR, z: .02, turn: TO_YOU }, kevin: { x: .52, y: FLOOR, z: .22, turn: TO_YOU - .12 },
};
/** Where each of them works: at the sign, up on the building, and between the wall and the letterbox. */
export const poseOf = (name: Name, kind?: Kind): Pose =>
  !kind ? WAITING[name] : name === 'violet' ? { x: -1.36, y: FLOOR, z: 1.36, turn: .75 } : name === 'jaden' ? SITE[kind].jaden : { x: 1.31, y: FLOOR, z: .9, turn: .05 };
/** Beside the wall while the courses go up, his hammer arm to it. On the app he is already at the foot of its ladder. */
export const FRONT = (kind: Kind): Pose => ({ x: kind === 'app' ? -.8 : .42, y: FLOOR, z: kind === 'app' ? .84 : 1.0, turn: 1.75, busy: true, back: true });
/** Beside the door with a wet brush, his back mostly to the visitor, so the brush is seen on it. High for the upper half. The app's door is low enough without. */
export const PAINTING = (kind: Kind, high = false): Pose => { const { x, z } = SITE[kind].door; return { x: x + .38, y: FLOOR, z: z + (kind === 'app' ? .4 : .37), turn: -2.5, busy: true, back: true, ...(high && kind !== 'app' ? { raised: true } : {}) }; };
/** How his arm has to stand for the brush to be this high above the ground: how far it turns, and how far the shoulder gives, down and forward. */
export const reachFor = (high: number, raised: boolean) => {
  const [up, out] = raised ? [.508, .26] : [.278, .175], long = Math.hypot(up, out), give = raised ? -.1 * Math.max(0, Math.min(1, (.82 - high) / .32)) : 0;
  const angle = Math.asin(Math.max(-1, Math.min(1, (high - .322 - give) / long)));
  return { x: Math.atan2(up, out) - angle, y: give, z: Math.max(-.1, Math.min(.08, .36 - long * Math.cos(angle))) };
};
