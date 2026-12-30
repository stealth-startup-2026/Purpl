import * as THREE from 'three';
import { stepModelRotation } from '@/components/brand/modelRotation';
import { clean, isAddress, isKind, type Answers, type Field, type Kind } from '../sentence';
import { CREW } from '../config';
import { disposeUnder, siteFont, type Picture } from '../usePicture';
import { BANDS, SITE, building, doorway } from './buildings';
import { COURSES, LADDER, PAINTED, STROKES, TIMES, ladder, onLadder, swingUp } from './climb';
import { FROM_HANDS, FRONT, NAMES, PAINTING, TO_YOU, founder, poseOf, reachFor, type Manner, type Name, type Pose } from './crew';
import { vec } from '@/components/team/headKit';
import { REST_YAW, FLOOR, bake, carve, freeze, group, mood, patch, shadow, tone, type Lettering } from './kit';
import { CRACK, GO, both, brush, grow, hang, lay, lower, raise, ring, rise, settle, shard, tile, smooth, strike, towards, unfold, wetAt, type Glide, type Move } from './motion';
import * as things from './things';

export type PlaceAnswer = {
  /** Every key, for the lettering and the dashes. */
  typed: Answers;
  /** On leaving a blank, or after a pause. */
  settled: Answers;
  /** The blank in focus. */
  at: Field | null;
  /** "email it" was pressed and nothing changed since. */
  opened: boolean;
};

type Layer = { node: THREE.Object3D; move: Move; delay: number; seconds: number; ease?: (t: number) => number; from?: number; /** Gone for good once it has played. */ once?: boolean; /** When the building goes: small things first, and a shadow shrinks where it lies. */ goes?: 'first' | 'next' | 'shade' };
type Part = {
  id: string; group: THREE.Group; layers: Layer[]; age: number; leaving: boolean;
  /** Goes in one frame, because what replaces it starts in the same place. */
  quick?: boolean;
  words?: Lettering;
  /** Seconds before there may be lettering on it. */
  speaks?: number;
  /** A building waits this long, while he climbs down, and then sinks. */
  down?: number;
  /** Panes, each with its colours for off and on, and the seconds since they were asked to light, or -1. */
  panes?: THREE.Object3D[]; on: number;
  /** Things that arrive bare and are painted at a set time. */
  coats?: { node: THREE.Object3D; at: number }[];
};
/** One value on its way somewhere: how far a door is open, how high a letter hangs. */
type Dial = { now: number; to: number; seconds: number };

/** How far back the camera stands from the empty plot, and once something else stands on it. */
const PLOT = 7.5, BUSY = 9.9;
/** How tall Jaden stands, and the least height kept in a short picture so that no roof is cut. */
const TOP = [.72, 1.5] as const;
const LEAVE = .22;
/** How long a building takes to sink into the ground, and how far it goes. */
const SINK = .45, DEEP = 2.95;
/** How long the board takes to come down, which is when it is nailed. */
const FIXED = .24;
/** Answers that arrive together play in the order of the sentence, about this far apart. */
const TURN = .45;
const SLOTS = ['plot', 'tools', 'building', 'board', 'step', 'sign', 'lamp', 'box', 'way', 'trees', 'glow'] as const;
type Slot = (typeof SLOTS)[number];

export function createPlace(font: string, crew = CREW): Picture<PlaceAnswer> & { root: THREE.Group } {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .1, 60);
  // The ground tips towards you with the place but does not turn with it.
  const tilt = new THREE.Group(), root = new THREE.Group();
  tilt.rotation.x = .2;
  root.rotation.y = REST_YAW;
  // Its top has a second set of colours, a step darker, for when the lights go up. The front is always the page's own purple.
  const floor = bake(things.ground(), [undefined, (_, normal, colour) => { if (normal.y > .5) colour.multiplyScalar(.74); }], 0);
  tilt.add(floor, root);
  const yard = things.yard();
  root.add(bake(group(shadow(...yard.children), yard)));
  scene.add(tilt);

  const standing = new Map<Slot, Part>();
  let leaving: Part[] = [], first = true, thaw: (() => void) | null = null;
  let kind: Kind | undefined, level = 0;
  const dials = {
    door: { now: 0, to: 0, seconds: .4 }, letter: { now: 0, to: 0, seconds: .6 }, flag: { now: 0, to: 0, seconds: .35 },
    lid: { now: 0, to: 0, seconds: .25 },
  } satisfies Record<string, Dial>;
  /** The nodes the dials turn, when they are there. */
  const held: { leaf?: THREE.Object3D; letter?: THREE.Object3D; dashes?: { mesh: THREE.Mesh; each: number }; flag?: THREE.Object3D; lid?: THREE.Object3D; mallet?: THREE.Object3D; board?: THREE.Object3D; panel?: THREE.Object3D; mover?: THREE.Object3D } = {};
  /** Seconds this place has been running, and when the next answer in line may start. */
  let clock = 0, free = 0, built = 0, /** When the plot is empty again. */ cleared = 0;
  /** The rock is waiting for the mallet. */
  let crack = false;
  let was = '', /** The shape of a short picture, across over down. 0 when it is tall. */ near = 0, /** How far it has shrunk: 0 at full height, 1 at its shortest. */ shrunk = 0, framed = false, calm = false, looking: Field | null = null, finished = false;
  /** Seconds since the press, once the letter is on its way in, and since the last letter of the name. */
  let since = 0, dab = Infinity, written = '';
  /** Seconds since the board was nailed down and the sign let go. */
  const fixed = { board: Infinity, sign: Infinity };
  let boardUp = false, signUp = false;

  // The camera. The foot of the picture is always the same piece of ground, so taller pictures only show more sky.
  let shown = 1;
  /** Turning it by hand. */
  const spin = { yaw: 0, speed: 0, to: 0, held: false };
  const HOME = -.18, view = { far: { now: PLOT, speed: 0 } as Glide, x: { now: HOME, speed: 0 } as Glide }, goal = { far: PLOT, x: HOME };
  const aim = () => {
    // Turned to the right, the letterbox swings out towards the edge, so the camera steps after it.
    const out = Math.max(0, spin.yaw), far = view.far.now * Math.max(1, 1.035 / shown) * (1 + .08 * out), half = far * Math.tan(THREE.MathUtils.degToRad(12));
    camera.position.set(view.x.now + .62 * out, half - 1.96, far);
    camera.rotation.set(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  /** The top of the thing being written on, in the place's own axes. */
  const subject = (at: Field) => {
    if (at === 'who') { const { x, y, z, h } = kind ? SITE[kind].board : { x: 0, y: -.16, z: -.5, h: .33 }; return vec(x, y + h + .06, z); }
    if (at === 'name') return vec(-1.445, .42, .95);
    if (at === 'email') return vec(things.MAIL.x, FLOOR + 1.3, things.MAIL.z);
    return vec(things.way().x, FLOOR + .75, things.way().z);
  };
  /** The corners of everything the visitor's words go on: the board, the sign with Violet at its foot, and the letterbox. None of it may be cut by an edge. */
  const marked = () => {
    const { x, y, z, w, h } = kind ? SITE[kind].board : { x: 0, y: -.16, z: -.5, w: 1.6, h: .33 };
    const points = [vec(x, y + h + .06, z), vec(x - w / 2, y + h + .04, z), vec(x + w / 2, y + h + .04, z),
      vec(-1.95, .38, 1.05), vec(-.93, .38, .85), vec(-1.68, FLOOR, 1.36), vec(-1.445, .42, .95),
      vec(things.MAIL.x - .3, FLOOR + 1.28, things.MAIL.z), vec(things.MAIL.x + .32, FLOOR + 1.28, things.MAIL.z), vec(things.MAIL.x, FLOOR + 1.3, things.MAIL.z)];
    // And the top of the building, with Jaden on it.
    if (kind) { const { x: jx, y: jy, z: jz } = SITE[kind].jaden; points.push(vec(jx, Math.max(jy + TOP[0], TOP[1]), jz), vec(0, TOP[1], 0)); }
    return points.map(p => p.applyAxisAngle(vec(0, 1, 0), REST_YAW).applyAxisAngle(vec(1, 0, 0), .2));
  };
  /**
   * Back to see all of it. As the picture gets shorter the camera comes in, as close as keeps what is written on whole.
   * It is one view for every blank, so going from one to the next does not move it.
   */
  const frameUp = (busy = framed) => {
    framed = busy;
    const wide = kind ? SITE[kind].far : busy ? BUSY : PLOT;
    Object.assign(goal, { far: wide, x: HOME });
    if (!near || !shrunk) return;
    const points = marked(), lens = Math.tan(THREE.MathUtils.degToRad(12)), by = smooth(Math.min(1, shrunk));
    for (let far = 5; far < wide; far += .02) {
      if (points.some(p => (p.y - far * lens + 1.96) / ((far - p.z) * lens) > .86)) continue;
      // How far to either side the camera may stand and still have every corner inside the picture.
      const reach = (p: THREE.Vector3) => (far - p.z) * lens * near * .95, from = Math.max(...points.map(p => p.x - reach(p))), to = Math.min(...points.map(p => p.x + reach(p)));
      if (from > to) continue;
      Object.assign(goal, { far: wide + (far - wide) * by, x: HOME + (Math.min(to, Math.max(from, HOME)) - HOME) * by });
      return;
    }
  };

  // The founders.
  type Spot = { x: number; y: number; z: number; turn: number };
  type Doing = 'rest' | 'front' | 'ladder' | 'door' | 'hit';
  /** One thing he does on his way: a hop over level ground, some steps of a ladder, or a walk along a roof. */
  type Leg = {
    how: 'hop' | 'climb' | 'walk'; to: Spot; seconds: number; doing: Doing;
    /** What he looks like from the start of it. */
    manner?: Manner;
    /** Not before this. */
    when?: () => boolean;
    /** Which ladder, and up or down to which step of it. */
    on?: Kind; level?: number;
    done?: () => void;
  };
  type Person = {
    name: Name; node: THREE.Group; /** A plain shadow for when he is on the move. */ under: THREE.Object3D; head: THREE.Object3D; arm: THREE.Object3D; hinge: THREE.Vector3; side: number; put?: THREE.Object3D; /** What Kevin has in his hands, and the seconds since he picked it up. */ load?: THREE.Object3D; grip: number;
    wears: string; manner: Manner; from: Spot; legs: Leg[]; age: number; doing: Doing;
    /** Where on a ladder he is, and the places he passed on the way up, so he can go back the same way. */
    level: number; from0: number; passed: Spot[]; on?: Kind;
    waved: number; dropped: number; swung: number; cast?: THREE.Object3D;
    /** Where the head is turned, and the seconds since it began to glance about. */
    yaw: Glide; pitch: Glide; glance: number;
  };
  const people = new Map<Name, Person>();
  /** Everyone's other outfits, out of sight, so changing one costs nothing the second time. */
  const wings = new THREE.Group();
  wings.visible = false;
  scene.add(wings);
  const GLANCE = 1.7, WAVE = 1.25, DROP = .2, HIT = .2, GRIP = .2;
  const wearing = ({ sit, busy, look, hold, reach, wave, climb, raised, mallet, back, kind: brings }: Manner) => [sit, busy, look, hold, reach, wave, climb, raised, mallet, back].map(Boolean).join() + (brings ?? '');
  const lift = (person: Person) => { if (person.cast) { root.remove(person.cast); disposeUnder(person.cast); person.cast = undefined; } };
  /** Turns the head about the foot of the neck. */
  const face = (person: Person) => {
    const { head, manner, yaw, pitch } = person, neck = vec(0, manner.sit ? .26 : .42, 0);
    head.rotation.set(pitch.now, yaw.now, 0, 'YXZ');
    head.position.copy(neck).sub(neck.clone().applyEuler(head.rotation));
  };
  const wear = (person: Person, manner: Manner) => {
    const id = wearing(manner), { name } = person, key = `${name} ${id}`;
    if (person.wears === id) return;
    lift(person);
    let node = wings.children.find(other => other.name === key) as THREE.Group | undefined;
    if (!node) {
      const { head, body, arm, hinge, side, put, load } = founder(name, manner);
      node = group(body, head, arm, ...(put ? [put] : []));
      node.userData.parts = { head, arm, hinge, side, put, load };
    }
    if (person.node) { const old = person.node; node.position.copy(old.position); node.rotation.copy(old.rotation); old.name = `${name} ${person.wears}`; wings.add(old); }
    node.name = name;
    root.add(node);
    const same = person.manner.kind === manner.kind && !person.manner.wave;
    Object.assign(person, node.userData.parts, { grip: node.userData.parts.load && !same ? 0 : person.grip, node, wears: id, manner, waved: manner.wave ? 0 : Infinity, dropped: manner.wave && name === 'kevin' ? 0 : Infinity });
    // The mallet is either in his hand or leaning on a stone.
    if (name === 'violet' && held.mallet) held.mallet.visible = !manner.mallet;
    face(person);
  };
  /** The building's own time. Once it is finished it has always been there. */
  const age = () => standing.get('building')?.age ?? Infinity;
  const holding = () => !!people.get('violet')?.manner.mallet;
  /** Nothing is still being built, so the tools can go down. */
  const ready = () => age() === Infinity && !crack;
  /** Where he should be and what he should be doing once nothing else is asked of him. */
  const wish = (name: Name): Pose => {
    const at = poseOf(name, kind), busy = !!kind && !at.look, mine = name === 'kevin' ? { kind } : {};
    // Kevin steps aside from the letterbox, or his raised hand would be lost against it.
    if (finished && ready()) return { ...at, ...mine, busy, wave: true, turn: TO_YOU, ...(name === 'kevin' ? { x: at.x - .17 } : {}) };
    // He is at the rock as soon as that blank is, and breaks it once it is filled.
    if (name === 'violet' && (crack || (looking === 'slow' && !finished && standing.get('way')?.id === 'rock'))) return { ...things.beside(), busy: true, mallet: true };
    // The brush up at the board while the name goes on, his back half turned.
    if (name === 'violet' && looking === 'name' && !finished) return { ...at, busy: true, raised: true, turn: 2.45 };
    return { ...at, ...mine, busy };
  };
  const met = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .01;
  const here = ({ node }: Person): Spot => ({ x: node.position.x, y: node.position.y, z: node.position.z, turn: node.rotation.y });
  const pose = (person: Person, { x, y, z, turn }: Spot) => { person.node.position.set(x, y, z); person.node.rotation.y = turn; };
  /** Draws him part of the way through what he is doing. */
  const put = (person: Person) => {
    const { from, node, under, legs: [leg] } = person;
    if (leg && person.age > 0) {
      const u = Math.min(1, person.age / leg.seconds), t = smooth(u), away = Math.hypot(leg.to.x - from.x, leg.to.z - from.z), round = Math.atan2(Math.sin(leg.to.turn - from.turn), Math.cos(leg.to.turn - from.turn));
      if (leg.how === 'climb') {
        person.level = person.from0 + (leg.level! - person.from0) * u;
        node.position.copy(onLadder(leg.on!, person.level));
        node.rotation.y = from.turn + round * Math.min(1, t * 3);
      } else {
        const s = leg.how === 'walk' ? u : t, mix = (a: number, b: number) => a + (b - a) * s;
        // Turning on the spot takes no hop. A walk is a few small steps.
        const up = away < .01 ? 0 : leg.how === 'walk' ? .022 * Math.abs(Math.sin(u * Math.PI * Math.max(1, Math.round(away / .22)))) : Math.max(.09, Math.min(.2, away * .16)) * Math.sin(t * Math.PI);
        node.position.set(mix(from.x, leg.to.x), mix(from.y, leg.to.y) + up, mix(from.z, leg.to.z));
        node.rotation.y = from.turn + round * Math.min(1, s * (leg.how === 'walk' ? 2.5 : 1));
      }
    }
    under.visible = !person.cast && node.position.y < FLOOR + .5 && person.level === 0;
    under.position.set(node.position.x, 0, node.position.z);
  };
  /** Standing still on the ground, he throws his real shadow. */
  const settled = (person: Person) => {
    put(person);
    if (person.cast || person.dropped < DROP || (person.load && person.grip < GRIP) || person.node.position.y > FLOOR + .01) return;
    person.under.visible = false;
    // Measured in the place's own axes, with the head straight, so it is the same shadow wherever he was looking.
    const straight = person.node.clone();
    straight.children[1].position.set(0, 0, 0);
    straight.children[1].rotation.set(0, 0, 0);
    straight.children[2].rotation.set(0, 0, 0);
    straight.children[2].position.copy(person.hinge);
    straight.children[3]?.position.set(0, 0, 0);
    root.add(person.cast = shadow(straight));
  };
  /** Nothing left to do: is he where he should be? If not, off he goes. True while there is something to do. */
  const next = (person: Person): boolean => {
    if (person.legs.length) return true;
    const want = wish(person.name), there = met(here(person), want), same = person.wears === wearing(want);
    if (there && same && Math.abs(person.node.rotation.y - want.turn) < 1e-4) {
      if (crack && person.name === 'violet') {
        // One blow, and the rock starts to crack on it.
        if (standing.get('way')?.age !== Infinity) return true;
        person.swung = 0;
        person.legs = [{ how: 'hop', to: want, seconds: HIT, doing: 'hit', done: smash }, { how: 'hop', to: want, seconds: .2, doing: 'hit' }];
        return true;
      }
      person.doing = 'rest';
      settled(person);
      return false;
    }
    // He puts one thing down and picks the next one up while he is bent over the first course.
    if (person.name === 'kevin' && there && !want.wave && person.manner.kind && want.kind && person.manner.kind !== want.kind) { if (age() < COURSES[0]) return true; wear(person, want); return true; }
    const hop = !there, near = Math.hypot(here(person).x - want.x, here(person).z - want.z) < .3, manner = want.mallet && hop ? { busy: true } : want;
    person.legs = [{ how: near ? 'walk' : 'hop', to: want, seconds: hop && !near ? .34 : same ? .2 : .16, doing: 'rest', manner }];
    return true;
  };
  const advance = (person: Person, seconds: number) => {
    let left = seconds;
    while (person.legs.length) {
      const [leg] = person.legs;
      if (person.age === 0) {
        if (leg.when && !leg.when()) { put(person); return; }
        person.from = here(person); person.from0 = person.level;
        if (leg.manner) wear(person, leg.manner);
        person.doing = leg.doing;
        if (!met(person.from, leg.to)) lift(person);
      }
      person.age += left;
      if (person.doing === 'hit') person.swung += left;
      if (person.age < leg.seconds) { put(person); return; }
      left = person.age - leg.seconds;
      person.age = 0;
      if (leg.how === 'climb') person.level = leg.level! > 0 && leg.level! < LADDER[leg.on!].last + 1 ? leg.level! : 0;
      pose(person, leg.to);
      person.legs.shift();
      leg.done?.();
    }
    put(person);
  };
  /** Back down the way he came. Returns how long it takes. */
  const climbDown = (person: Person) => {
    const { on, passed } = person, legs: Leg[] = [];
    if (!on || !passed.length) return 0;
    let last = here(person), seconds = 0;
    for (const to of [...passed].reverse()) {
      const down = to === passed[0], away = Math.hypot(to.x - last.x, to.y - last.y, to.z - last.z);
      // From the roof he starts at the top step, and from the ladder at whichever he is on.
      const level = person.level || LADDER[on].last;
      const leg: Leg = down ? { how: 'climb', on, to, level: 0, seconds: .05 + .06 * level, doing: 'ladder', manner: { climb: true }, done: () => { person.passed = []; person.on = undefined; } }
        : { how: 'walk', to: { ...to, turn: Math.PI }, seconds: away / 5 || .001, doing: 'rest', manner: { busy: true, back: true }, done: () => { person.passed.pop(); } };
      legs.push(leg); seconds += leg.seconds; last = to;
    }
    person.legs = legs; person.age = 0;
    return seconds;
  };
  /** What each of them does when a building goes, or comes, or both. Returns how long the plot has to wait for them. */
  const orders = (what: Kind | undefined) => {
    let wait = 0;
    const clear = () => clock >= cleared;
    for (const person of people.values()) {
      const { name } = person, home = poseOf(name, what), started = () => age() >= -.3 && clear();
      if (name === 'jaden') { person.legs = []; person.age = 0; wait = climbDown(person); } else { person.legs = []; person.age = 0; }
      if (!what) { person.legs.push({ how: 'hop', to: home, seconds: .36, doing: 'rest', manner: {}, when: () => clock >= cleared + .25 }); continue; }
      if (name === 'kevin') { if (!met(here(person), home)) person.legs.push({ how: 'hop', to: home, seconds: .42, doing: 'rest', manner: { busy: true, kind: what }, when: started }); continue; }
      if (name === 'violet') {
        // Coming from the sign, he goes round in front of Jaden, who is at the foot of the app's ladder.
        const round = what === 'app' && here(person).x < -.9;
        if (round) person.legs.push({ how: 'hop', to: { x: -.62, y: FLOOR, z: 1.42, turn: 1.9 }, seconds: .2, doing: 'rest', manner: { busy: true, back: true }, when: started });
        person.legs.push({ how: 'hop', to: PAINTING(what), seconds: round ? .28 : .4, doing: 'door', manner: PAINTING(what, true), when: started },
          { how: 'hop', to: PAINTING(what), seconds: .02, doing: 'door', manner: PAINTING(what), when: () => age() >= STROKES[1] },
          { how: 'hop', to: home, seconds: what === 'app' ? .4 : .3, doing: 'rest', manner: { busy: true }, when: () => age() >= PAINTED(what) });
        continue;
      }
      const { leave, stood, up, top, pace, place } = TIMES(what), { last, over } = LADDER[what], foot = { ...onLadder(what, 0), turn: Math.PI }, head = { ...onLadder(what, last), turn: Math.PI }, front = FRONT(what);
      const passed = (to: Spot) => () => { person.passed.push(to); };
      person.legs.push({ how: 'hop', to: front, seconds: what === 'app' ? .32 : .4, doing: 'front', manner: front, when: () => started() && (what !== 'app' || age() >= -.08) },
        // He pushes it up from beside it, then steps in front of it. On the app he pulls it up from its foot.
        ...(what === 'app' ? [] : [{ how: 'hop', to: { ...foot, x: foot.x + .32, turn: -1.5 }, seconds: .17, doing: 'ladder', manner: { climb: true }, when: () => age() >= leave } satisfies Leg]),
        { how: 'walk', to: foot, seconds: what === 'app' ? .14 : up - stood, doing: 'ladder', manner: { climb: true }, when: () => age() >= (what === 'app' ? leave : stood), done: () => { person.passed = [foot]; person.on = what; } },
        { how: 'climb', on: what, to: head, level: last, seconds: top - up, doing: 'ladder', when: () => age() >= up, done: passed(head) });
      let from: readonly number[] | undefined;
      for (const [x, y, z] of over) {
        const to = { x, y, z, turn: from ? Math.atan2(x - from[0], z - from[2]) : 2.4 };
        person.legs.push({ how: 'walk', to, seconds: from ? pace * Math.hypot(x - from[0], y - from[1], z - from[2]) : pace * .25, doing: 'rest', manner: { busy: true, back: true }, done: passed(to) });
        from = [x, y, z];
      }
      person.legs.push({ how: 'walk', to: home, seconds: Math.max(.06, from ? pace * Math.hypot(home.x - from[0], home.y - from[1], home.z - from[2]) : place - top), doing: 'rest', manner: { ...home, busy: !home.look }, done: passed(home) });
    }
    return wait;
  };
  /** What his arm is doing. True while it is doing something. */
  const work = (person: Person) => {
    const { name, arm, hinge, doing, node, manner } = person, home = age(), working = !!manner.busy && !manner.wave, resting = !person.legs.length;
    let x = 0, z = 0, y = 0, out = 0;
    if (person.waved < WAVE && resting) z = -person.side * .34 * Math.sin(person.waved * 11) * (1 - person.waved / WAVE);
    else if (name === 'jaden') {
      if (doing === 'front') x = strike(home, COURSES.slice(1));
      else if (doing === 'ladder') x = .22 * Math.sin(person.level * Math.PI) - (kind && home > TIMES(kind).swing && home < TIMES(kind).stood ? .5 * Math.sin((home - TIMES(kind).swing) / (TIMES(kind).stood - TIMES(kind).swing) * Math.PI) : 0);
      // On the roof each blow brings something in, and one fixes the board.
      else if (resting && kind && working) x = strike(home, TIMES(kind).hits) || strike(standing.get('board')?.age ?? Infinity, [FIXED]);
    }
    // He puts the first course down, and picks up the next thing.
    else if (name === 'kevin' && working) { const down = smooth(Math.min(1, Math.max(0, (home - .1) / .2))) - smooth(Math.min(1, Math.max(0, (home - .5) / .35))); x = .5 * down; y = -.07 * down; }
    else if (name === 'violet') {
      if (doing === 'hit') x = strike(person.swung, [HIT]);
      // The brush goes down the door from top to foot, and the paint follows it.
      else if (doing === 'door' && kind && node.position.y < FLOOR + .01 && home > STROKES[0] - .1 && home < PAINTED(kind)) { const { up = 0, h } = SITE[kind].door; ({ x, y, z: out } = reachFor(up + h - .04 - (h - .14) * brush(home, STROKES), !!manner.raised)); }
      // A dab of the brush for every letter of the name.
      if (!x && dab < .3 && resting) { const reach = Math.sin(dab / .3 * Math.PI); x = .1 * reach; y = .05 * reach; z = .25 * reach; }
    }
    arm.rotation.set(x, 0, z);
    arm.position.set(hinge.x, hinge.y + y, hinge.z + out);
    // The old thing goes as he bends down with it, and the next one comes up in his hands.
    if (person.load) {
      const swap = !person.legs.length && !!kind && !!manner.kind && manner.kind !== kind, size = Math.max(.001, swap ? 1 - smooth(Math.min(1, Math.max(0, (home - .08) / .2))) : smooth(Math.min(1, person.grip / GRIP)));
      person.load.scale.setScalar(size); person.load.position.set(0, .22, .29).multiplyScalar(1 - size);
    }
    if (person.put) person.put.position.copy(FROM_HANDS).multiplyScalar(1 - smooth(Math.min(1, person.dropped / DROP)));
    return x !== 0 || y !== 0 || z !== 0 || out !== 0;
  };
  /** Straight to where he belongs, with nothing left to do. */
  const land = (person: Person) => {
    const want = wish(person.name);
    Object.assign(person, { legs: [], age: 0, level: 0, on: undefined, passed: [], doing: 'rest' });
    wear(person, want);
    lift(person);
    pose(person, want);
    if (kind && person.name === 'jaden') {
      const { last, over } = LADDER[kind];
      person.on = kind;
      person.passed = [{ ...onLadder(kind, 0), turn: Math.PI }, { ...onLadder(kind, last), turn: Math.PI }, ...over.map(([x, y, z]) => ({ x, y, z, turn: 0 })), want];
    }
    if (kind === 'app' && person.name === 'jaden') person.level = LADDER.app.last;
    person.waved = person.dropped = person.glance = person.grip = Infinity;
    settled(person);
  };
  /** Where a head should point: at the blank being filled, or the thing it is written on. */
  const attention = ({ legs, node, glance }: Person): [number, number] => {
    const { x, y, z } = node.position, turn = node.rotation.y, about = turn + REST_YAW, within = (yaw: number) => Math.max(-1 - about, Math.min(1 - about, Math.max(-.95, Math.min(.95, yaw))));
    if (legs.length) return [0, 0];
    if (glance < GLANCE) return [within(glance < .65 ? .6 : glance < 1.25 ? -.5 : 0), 0];
    // With his back to the visitor he watches his own hands.
    if (!looking || finished || Math.cos(about) < .2) return [0, 0];
    const you: [number, number] = [within(TO_YOU - turn), .2];
    if (looking === 'what') return you;
    const to = subject(looking).sub(vec(x, y + .5, z)), yaw = Math.atan2(to.x, to.z) - turn;
    // It is behind him, so he looks at the person writing.
    if (Math.abs(yaw) > 2) return you;
    return [within(yaw), Math.max(-.24, Math.min(.32, -Math.atan2(to.y + .12, Math.hypot(to.x, to.z))))];
  };
  /** The first time, everyone is simply there. */
  const gather = () => {
    if (!crew || people.size) return;
    for (const name of NAMES) {
      const under = patch(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [Math.cos(a) * .15 + .04, Math.sin(a) * .11 - .03] as const; }), '#220844', .012);
      root.add(under);
      const person = { name, under, wears: '', manner: {}, legs: [], age: 0, level: 0, passed: [], doing: 'rest', swung: Infinity, waved: Infinity, dropped: Infinity, grip: Infinity, glance: Infinity, yaw: { now: 0, speed: 0 }, pitch: { now: 0, speed: 0 } } as unknown as Person;
      people.set(name, person);
    }
  };

  const progress = (part: Part, { delay, seconds, ease = settle }: Layer) => part.age <= delay ? 0 : ease(Math.min(1, (part.age - delay) / seconds));
  /** Goes from wherever it had got to, in case it was still arriving. */
  const leave = (part: Part, wait = 0, quick = false) => {
    for (const layer of part.layers) { layer.from = progress(part, layer); if (layer.once && layer.from >= 1) layer.from = 0; }
    Object.assign(part, { leaving: true, quick, age: -wait });
    leaving.push(part);
  };
  const show = (part: Part) => {
    const q = part.down === undefined ? 0 : Math.min(1, Math.max(0, (part.age - part.down) / SINK)), deep = DEEP * q * q;
    for (const layer of part.layers) {
      const from = layer.from ?? 1;
      const t = !part.leaving ? progress(part, layer) : part.down === undefined ? from * Math.min(1, 1 - part.age / LEAVE) : layer.goes === 'first' ? from * Math.max(0, 1 - part.age / LEAVE) : layer.goes === 'next' ? from * Math.min(1, Math.max(0, 2 - part.age / LEAVE)) : layer.goes === 'shade' ? from * (1 - q) : from;
      layer.node.visible = t > 0;
      if (t > 0) layer.move(layer.node, t);
      if (t > 0 && deep && layer.goes === 'shade') layer.node.position.y += deep;
    }
    // A whole building goes down in one piece, with its ladder.
    part.group.position.y = -deep;
    if (part.words) part.words.visible = part.age >= (part.speaks ?? 0);
    if (!part.leaving) part.coats?.forEach(({ node, at }) => tone(node, part.age >= at ? 1 : 0));
  };
  const done = (part: Part) => part.layers.every(({ delay, seconds }) => part.age >= delay + seconds);
  /** The windows come on one after another, then the walls near them warm. True while there is more to come. */
  const light = (part: Part) => {
    const panes = part.panes ?? [], gap = Math.min(.12, .5 / panes.length), end = panes.length * gap;
    panes.forEach((pane, i) => tone(pane, part.on >= (i + 1) * gap ? 1 : 0));
    for (const { node } of part.layers) if (!node.userData.panes) tone(node, part.on >= end ? level : 0);
    return part.on >= 0 && part.on < end;
  };

  /** `split` when it is made from the rock that stood here before. */
  const make = (slot: Slot, id: string, split = false): Part => {
    const marked = (goes: Layer['goes'], node: THREE.Object3D) => { part.layers[part.layers.length - 1].goes = goes; return node; };
    const part: Part = { id, group: Object.assign(new THREE.Group(), { name: slot }), layers: [], age: 0, leaving: false, on: -1 };
    // A wrapper each, so a part's own position is never written over.
    const add = (node: THREE.Object3D, move: Move, seconds = .48, delay = 0, ease?: Layer['ease']) => {
      const wrap = group(node);
      part.layers.push({ node: wrap, move, delay, seconds, ease });
      part.group.add(wrap);
      return wrap;
    };
    if (slot === 'plot') { const pegs = things.pegs(); add(bake(group(shadow(...pegs.children), pegs)), rise(.5)); }
    if (slot === 'tools') { const box = things.toolbox(things.TOOLS[kind ?? 'plot']!); add(bake(group(shadow(box), box)), rise(.3), .3); }
    if (slot === 'building' && kind) {
      const { body, top, front, bits, lit, dark, mover, lamps, roof, aloft, rig, sky, marks } = building(kind), way = doorway(kind), { hits, stood } = TIMES(kind);
      const all = [...lamps, things.LAMP], moods = [mood([]), mood(all), mood(all, 1.9)];
      // The shadow is measured before the parts are joined.
      const under = shadow(...body.children.slice(0, 3), ...top.children.slice(0, 2));
      marked('shade', add(bake(under), grow(0, FLOOR, 0), .5, .05, smooth));
      // The walls go up in three courses, with the door and the windows already in them. Whatever fits in one course arrives whole.
      const walls = new THREE.Box3().setFromObject(body.children[1]), cut = [.34, .68].map(k => walls.min.y + (walls.max.y - walls.min.y) * k), courses = [group(), group(), group()];
      for (const thing of [...body.children, ...front.children, ...way.frame.children, ...way.light.children]) {
        const { min, max } = new THREE.Box3().setFromObject(thing), low = cut.filter(y => min.y > y - .01).length, high = cut.filter(y => max.y > y + .01).length;
        if (max.y - min.y < .3) { courses[high].add(thing); continue; }
        // Each course runs a hair down over the one below, so no crack shows between them.
        for (let n = low; n <= high; n++) courses[n].add(low === high ? thing : carve(thing, [...(n > low ? [[vec(0, 1, 0), cut[n - 1] - .006] as const] : []), ...(n < high ? [[vec(0, -1, 0), -cut[n]] as const] : [])], '#8f7aa3'));
      }
      courses.forEach((course, n) => add(bake(course, moods), lay, .13, COURSES[n] - .13, t => t));
      const eaves = new THREE.Box3().setFromObject(top).min.y, brow = walls.max.y;
      if (roof) {
        // The frame first, then the slopes, then the tiles row by row. The frame goes once it is covered.
        add(bake(roof.frame), (node, t) => { raise(brow)(node, smooth(Math.min(1, t * 2.4))); if (t >= 1) node.visible = false; }, .46, .96, t => t);
        part.layers[part.layers.length - 1].once = true;
        add(bake(top, moods), raise(brow), .16, 1.22, smooth);
        roof.rows.forEach((row, i) => add(bake(row, moods), tile, .12, 1.26 + i * .08, t => t));
      } else add(bake(top, moods), lay, .13, .9, t => t);
      // The ladder is there before anyone needs it, and stays.
      const steps = ladder(kind), from = .06;
      const leant = add(bake(group(...steps.rails, steps.rungs)), swingUp(kind, from), stood - from, from, t => t);
      leant.name = 'ladder';
      marked('shade', add(bake(shadow(...ladder(kind).rails)), grow(LADDER[kind].x, FLOOR, LADDER[kind].foot), .15, stood - .15, smooth));
      // The door arrives in its first pale coat.
      const primer = new THREE.Color('#d8cbe3'), leaf = way.leaf, halves = [...leaf.children].map(half => bake(half, [(_, __, colour) => { colour.lerp(primer, .8); }, undefined], 1.2)), hinge = group(...halves);
      part.coats = halves.map((node, i) => ({ node, at: wetAt((i + .5) / BANDS, STROKES) }));
      // The door is made in place and hung on its own edge.
      hinge.position.copy(leaf.position);
      held.leaf = hinge;
      add(hinge, unfold(.36), .1, .5).userData.panes = true;
      const panes = dark.children.map((off, i) => {
        const pane = bake(group(off.clone())), on = bake(group(lit.children[i].clone()));
        const mesh = pane.children[0] as THREE.Mesh;
        mesh.userData.tones = [mesh.geometry.attributes.color, (on.children[0] as THREE.Mesh).geometry.attributes.color];
        return pane;
      });
      // Never past its place: that would push the panes through the wall behind them. A window in the roof goes in with the roof.
      const high = panes.filter(pane => new THREE.Box3().setFromObject(pane).min.y > eaves), low = panes.filter(pane => !high.includes(pane));
      add(group(...low), unfold(.36), .34, 1.2, t => Math.min(1, settle(t))).userData.panes = true;
      if (high.length) add(group(...high), roof ? tile : lay, .12, 1.5, t => t).userData.panes = true;
      part.panes = panes;
      // The small things come in five lots, one after another, each on a blow of his hammer.
      const each = Math.ceil(bits.children.length / 5), small = [...bits.children];
      for (let i = 0; i * each < small.length; i++) {
        const lot = small.slice(i * each, (i + 1) * each), node = group(...lot), low = new THREE.Box3().setFromObject(node);
        const middle = low.getCenter(new THREE.Vector3());
        const under = lot.filter(thing => new THREE.Box3().setFromObject(thing).min.y < FLOOR + .02);
        if (under.length) node.add(shadow(...under));
        marked('first', add(bake(node, moods), grow(middle.x, low.min.y, middle.z), .26, hits[Math.floor(i / 2)] + i % 2 * .09));
      }
      const own = (node: THREE.Object3D, seconds: number, delay: number) => { const { x, y, z } = new THREE.Box3().setFromObject(node).getCenter(vec(0, 0, 0)); marked('first', add(bake(group(node), moods), grow(x, y, z), seconds, delay)); };
      // What is on the tiles of the phone, each from its own middle.
      marks.children.slice().forEach((one, i) => own(one, .22, hits[Math.floor(i / 2)] + i % 2 * .09));
      // Stood up on the roof beside him, put up from it, or hung in the sky, each from its own place.
      aloft.forEach((node, i) => kind === 'app' ? own(node, .22, hits[i]) : marked('first', add(bake(node, moods), raise(new THREE.Box3().setFromObject(node).min.y), .2, hits[i] - .02, smooth)));
      if (rig.children.length) marked(mover.children.length ? 'next' : 'first', add(bake(rig, moods), raise(new THREE.Box3().setFromObject(rig).min.y), .2, hits[0], smooth));
      sky.children.slice().forEach((one, i) => own(one, .22, hits[1] + i * .08));
      const paint = things.paint(), fence = things.fence();
      marked('first', add(bake(group(shadow(paint), paint)), rise(.3), .25, .2, smooth));
      marked('first', add(bake(group(shadow(...fence.children), fence)), rise(.5), .45, 1.05));
      // What hangs from the crane comes once the crane has stood for a moment.
      if (mover.children.length) marked('first', add(held.mover = bake(mover, moods), kind === 'website' ? grow(.5, -.42, .6) : grow(.31, 1.24, 0), .26, kind === 'website' ? hits[1] + .09 : hits[0] + .42, kind === 'website' ? undefined : smooth));
    }
    if (slot === 'step' && kind) add(bake(group(things.doorlight(kind), things.mat(kind))), rise(.1), .3, .2);
    if (slot === 'board') {
      const { wood, words, at } = things.board(kind, font);
      const node = group(held.board = group(bake(wood), words));
      node.position.copy(at);
      // Let down from the edge of the roof, on the app moved in from the ladder, and on the store stood up on the roof from his side. It stops as his hammer lands.
      add(node, kind === 'store' ? both(t => .3 * (1 - t), at.y) : kind ? kind === 'app' ? lower(-.4, 0) : lower(0, .16) : rise(1.6), kind ? FIXED : .35, 0, smooth);
      part.words = words;
    }
    if (slot === 'sign') {
      const { post, panel, words, bird, at, turn } = things.sign(font), place = (node: THREE.Object3D) => { const g = group(node); node.position.copy(at); node.rotation.y = turn; return g; };
      const stand = place(group(post, panel)), under = shadow(stand);
      stand.children[0].clear();
      // It stops, the bird lands on it, and then there are letters.
      add(bake(group(under, place(post))), rise(1.4), .28, 0, smooth);
      add(place(group(held.panel = group(bake(panel), words))), rise(1.4), .28, 0, smooth);
      add(bake(place(bird)), lower(-.7, .36), .2, .26, smooth);
      part.words = words; part.speaks = .46;
    }
    if (slot === 'lamp') {
      // Dark until it stands.
      const [cold, warm] = [false, true].map(on => { const post = things.lamp(on); return bake(group(shadow(post), post)); }), mesh = cold.children[0] as THREE.Mesh;
      mesh.userData.tones = [mesh.geometry.attributes.color, (warm.children[0] as THREE.Mesh).geometry.attributes.color];
      add(cold, rise(1.5), .35, .05, smooth);
      part.coats = [{ node: cold, at: .5 }];
      add(bake(things.pool()), grow(things.LAMP.x, FLOOR, things.LAMP.z), .3, .5);
    }
    if (slot === 'box') {
      const stand = (node: THREE.Object3D) => { const g = group(node); g.position.copy(things.MAIL); g.rotation.y = things.MAIL_TURN; g.scale.setScalar(.92); return g; };
      const box = stand(things.letterbox());
      add(bake(group(shadow(box), box), [mood([])]), rise(.9), .35);
      const { paper, dashes } = things.envelope(), sheet = bake(paper), marks = dashes.map(dash => bake(dash));
      const mesh = marks[0].children[0] as THREE.Mesh, each = mesh.geometry.attributes.position.count;
      const row = bake(group(...marks)), letter = group(sheet, row);
      held.letter = letter;
      held.dashes = { mesh: row.children[0] as THREE.Mesh, each };
      held.dashes.mesh.userData.loose = true;
      // Up out of the open box, so it is never in the air.
      add(stand(letter), rise(.36), .28, .56, smooth);
      const arm = bake(things.flag());
      arm.position.copy(things.FLAG);
      held.flag = arm;
      const lid = group(bake(things.lid()));
      lid.position.copy(things.LID);
      held.lid = lid;
      add(stand(lid), rise(.9), .35);
      add(stand(arm), rise(.9), .35);
    }
    if (slot === 'way') {
      if (id === 'rock') {
        const stone = things.rock(), under = shadow(stone);
        add(bake(under), rise(.1), .3); add(bake(stone), rise(.45));
      } else things.steps(kind).forEach((piece, i) => {
        const at = new THREE.Box3().setFromObject(piece).getCenter(vec(0, 0, 0));
        const node = bake(group(shadow(piece), piece));
        if (!split) add(node, rise(.3), .4, i * .06);
        else {
          // The rock itself, cracked through. Each piece carries its share to where a step belongs, and the step takes its place.
          const { piece: chunk, from: [x, z], away, flat, wait } = things.shards()[i], all = CRACK + wait + GO;
          add(bake(group(shadow(chunk), chunk)), shard(away, [at.x - x, at.z - z], wait, flat), all, 0, t => t);
          part.layers[part.layers.length - 1].once = true;
          add(node, grow(at.x, FLOOR, at.z), .2, all - .14, smooth);
        }
      });
      if (crew) {
        const leans = things.leaning(id !== 'rock');
        held.mallet = group(bake(group(shadow(leans), leans)));
        held.mallet.visible = !holding();
        add(held.mallet, rise(.4), split ? 1e-5 : .4, 0, smooth);
      }
    }
    if (slot === 'trees') {
      things.TREES.forEach(([x, z, size, seed, slim], i) => { const tree = things.tree(x, z, size, seed, slim); add(bake(group(shadow(tree), tree)), grow(x, FLOOR, z), .55, .3 + i * .12); });
      things.TUFTS.forEach(([x, z, size], i) => add(bake(things.tuft(x, z, size)), grow(x, FLOOR, z), .4, .5 + i * .12));
      things.FLOWERS.forEach(([a, b, tall], i) => { const flower = things.flower(a, b, tall, i); add(bake(flower), rise(.3), .35, .55 + i * .05); });
    }
    // The press: light runs out of the door and the window over the ground, and the trees light up.
    if (slot === 'glow' && kind) {
      const { door, window, lamp, trees } = things.spill(kind), at = doorway(kind).leaf.position, [a, b] = SITE[kind].shine;
      add(bake(door), grow(at.x + .2, FLOOR, at.z), .5, .2, smooth);
      if (window) add(bake(window), grow((a + b) / 2, FLOOR, .5), .45, .4, smooth);
      add(bake(lamp), grow(things.LAMP.x, FLOOR, things.LAMP.z), .35, .5);
      trees.forEach((lights, n) => lights.children.slice().forEach((one, i) => { const middle = new THREE.Box3().setFromObject(one).getCenter(vec(0, 0, 0)); add(bake(group(one)), grow(middle.x, middle.y, middle.z), .25, .55 + n * .1 + i * .07); }));
    }
    return part;
  };
  const remove = (part: Part) => {
    root.remove(part.group);
    disposeUnder(part.group);
  };

  /** The blow lands: the rock goes, and its own pieces are there in the same frame. */
  const smash = () => {
    const rock = standing.get('way');
    crack = false;
    if (!rock) return;
    standing.delete('way');
    remove(rock);
    const part = make('way', `steps ${kind ?? ''}`, true);
    // Just begun, so there is no frame with nothing there.
    part.age = 1e-4;
    standing.set('way', part);
    root.add(part.group);
    show(part);
  };
  /** Puts everything a dial turns where the dial says. */
  const turnAll = () => {
    const { leaf, letter, flag, lid, board, panel } = held;
    // A crack for who it is for, and all the way when the letter goes.
    if (leaf) leaf.rotation.y = -.62 * smooth(Math.min(1, dials.door.now)) - .48 * smooth(Math.max(0, dials.door.now - 1));
    if (lid) lid.rotation.x = -2.95 * smooth(dials.lid.now);
    if (letter) {
      const t = dials.letter.now, down = smooth(Math.min(1, t)), inside = smooth(Math.max(0, t - 1));
      // It waits standing in the slot, high enough that every dash shows above the rim.
      letter.position.set(0, .81 - .01 * down - .2 * inside, -.1 - .02 * down);
      letter.rotation.set(-.05 * down, 0, .03 - .03 * down);
    }
    if (flag) { const down = 1 - smooth(dials.flag.now); flag.rotation.set(-1.4 * down, 1.5 * down, 0); }
    // Held by its top left bolt while it is written on. Leaving the blank nails it down.
    if (board) {
      const { w, h } = kind ? SITE[kind].board : { w: 1.6, h: .33 };
      hang(board, ...things.boltOf(w, h), .05 * (boardUp ? ring(fixed.board / .6, 1.5) : 1));
      if (idle?.what === 'card') board.position.y += .06 * Math.abs(Math.sin(idle.age / .9 * Math.PI)) * Math.max(0, 1 - idle.age / 1.8);
    }
    if (panel) { const { hang: y } = things.SIGN, by = signUp ? ring(fixed.sign / .6 + .25, 1) : 0; panel.rotation.x = .34 * by; panel.position.set(0, y - y * Math.cos(.34 * by), -y * Math.sin(.34 * by)); }
    const { mover } = held;
    if (mover) {
      mover.position.set(0, 0, 0); mover.rotation.set(0, 0, 0);
      if (idle?.what === 'pointer') {
        // Over to the first button, a click, and back.
        const t = idle.age, there = smooth(Math.min(1, t / .6)) - smooth(Math.min(1, Math.max(0, (t - 1.2) / .6))), press = Math.max(0, 1 - Math.abs(t - .85) / .13);
        mover.position.set(-.34 * there, -.16 * there, -.05 * press);
      }
      if (idle?.what === 'crane') hang(mover, .26, 1.3, .1 * Math.sin(idle.age * 5.2) * Math.max(0, 1 - idle.age / 1.9));
    }
    root.rotation.y = REST_YAW + spin.yaw;
    // Turned to the right, the near end of the path swings out past the front of the ground. The place steps back by as much, so nothing hangs over it.
    root.position.z = -Math.max(0, 1.86 * Math.cos(spin.yaw) + 1.18 * Math.sin(spin.yaw) - 1.88);
    aim();
  };
  /** One small thing in a quiet moment. */
  let idle: { what: 'look' | 'pointer' | 'crane' | 'card'; age: number } | null = null, lastIdle = '', nextLook = 1;
  const melt = () => { thaw?.(); thaw = null; };
  // Everything in the place is joined, not the ground, so turning it by hand moves one thing.
  const rest = () => { if (!thaw) thaw = freeze(root); };
  const DIALS = Object.values(dials);
  /** Each thing waits for the one it belongs to. Going back never waits. */
  const mayTurn = (dial: Dial) => {
    if (dial.to < dial.now) return true;
    const home = standing.get('building'), sheet = standing.get('board'), box = standing.get('box');
    if (dial === dials.door) return home?.age === Infinity && !!sheet && sheet.age > .4 && (dial.now < 1 || ready());
    if (dial === dials.lid) return !!box && box.age > .3;
    if (dial === dials.letter) return box?.age === Infinity && dials.lid.now >= .6;
    if (dial === dials.flag) return dials.letter.now >= 1.55;
    return true;
  };

  return {
    scene, root,
    camera(aspect, visible = aspect) { camera.aspect = aspect; shown = visible; aim(); return camera; },
    near(on, by = 1) {
      near = on; shrunk = by;
      frameUp();
      // With motion turned down the view is simply there.
      if (calm) { view.far = { now: goal.far, speed: 0 }; view.x = { now: goal.x, speed: 0 }; }
    },
    set({ typed, settled, at, opened }, reduced) {
      calm = reduced;
      const what = isKind(settled.what) ? settled.what : undefined;
      const who = clean(typed.who), name = clean(typed.name), email = clean(typed.email);
      const posted = isAddress(settled.email) && isAddress(typed.email), whoDone = !!clean(settled.who) && !!who, named = !!clean(settled.name) && !!name;
      if (name !== written && at === 'name' && !reduced && crew) dab = 0;
      written = name;
      const still = reduced || first, on = what ?? '';
      const want: Record<Slot, string> = {
        plot: what ? '' : 'pegs',
        // The same box in the same place stays where it is.
        tools: (things.TOOLS[what ?? 'plot'] ?? []).join(),
        building: on,
        board: at === 'who' || who ? `board ${on}` : '',
        step: whoDone && what ? `step ${on}` : '',
        sign: at === 'name' || name ? 'sign' : '',
        lamp: named ? 'lamp' : '',
        box: at === 'email' || email ? 'box' : '',
        way: clean(settled.slow) ? `steps ${on}` : 'rock',
        trees: what && whoDone && named && posted ? 'trees' : '',
        glow: opened && what ? `glow ${on}` : '',
      };
      const write = () => {
        standing.get('board')?.words?.write(who);
        standing.get('sign')?.words?.write(name);
        held.dashes?.mesh.geometry.setDrawRange(0, Math.min(things.DASHES, Math.ceil([...email].length / 1.6)) * held.dashes.each);
      };
      // Most keys only change the lettering, so nothing else is touched.
      const now = [...Object.values(want), at, opened, whoDone, named, posted, reduced].join('|');
      if (now === was) return write();
      was = now;
      first = false;
      melt();
      const swap = (standing.get('building')?.id ?? '') !== on;
      kind = what; looking = at; finished = opened && !!what;
      gather();
      if (want.way === 'rock' || still || !crew) crack = false;
      if (swap && !still) {
        // He climbs down, the old building sinks, and only then does the next one start.
        const old = standing.get('building'), wait = orders(what);
        if (old && old.age > 0) cleared = Math.max(cleared, clock + wait + SINK);
        if (old) old.down = wait;
      }
      frameUp(!!(at && at !== 'what' && at !== 'slow') || !!(who || name || email));
      free = Math.max(free, clock);
      for (const slot of SLOTS) {
        const old = standing.get(slot);
        if ((old?.id ?? '') === want[slot]) continue;
        const wait = slot === 'building' && crew ? .3 : 0;
        // Its turn: after the answers before it, and never before what it stands on.
        if (slot === 'way' && old?.id === 'rock' && crew && !still) { crack = true; continue; }
        let start = Math.max(clock + wait + (old ? LEAVE : 0), free);
        // A choice changed halfway never waits behind the answers it is for.
        if (slot === 'building') start = Math.max(clock + wait, cleared + .05);
        if (slot === 'board' && what) start = Math.max(start, built + TIMES(what).place);
        // Violet has to be back from the door.
        if (slot === 'sign' && what && crew) start = Math.max(clock + (old ? LEAVE : 0), built + PAINTED(what) + (what === 'app' ? .4 : .3));
        if (slot === 'step') start = Math.max(clock, (standing.get('board')?.age ?? 0) < 0 ? free : clock, built + (what ? TIMES(what).place : 0) + .1);
        if (slot === 'lamp') start = Math.max(clock + .15, clock - Math.min(0, standing.get('sign')?.age ?? 0) + .3);
        const split = slot === 'way' && !!old && old.id === 'rock' && old.age === Infinity;
        if (slot === 'way') start = split ? Math.max(clock, free) : Math.max(clock + (old ? LEAVE : 0), cleared + (old && what ? .9 : 0));
        if (slot === 'plot' || slot === 'tools') start = Math.max(clock + LEAVE, cleared);
        // Held back in `step` until everything is built.
        if (slot === 'glow') start = clock;
        if (old) {
          standing.delete(slot);
          if (still || (slot === 'building' && old.age <= 0)) remove(old); else leave(old, split ? start - clock : 0, split);
          if (slot === 'building') { held.leaf = held.mover = undefined; dials.door.now = 0; }
          if (slot === 'board') held.board = undefined;
          if (slot === 'sign') held.panel = undefined;
          if (slot === 'box') { held.letter = held.dashes = held.flag = held.lid = undefined; dials.letter.now = dials.flag.now = dials.lid.now = 0; }
          if (slot === 'way') held.mallet = undefined;
        }
        if (!want[slot]) continue;
        const part = make(slot, want[slot], split);
        part.age = clock - start;
        if (slot === 'building') built = start;
        if (slot === 'building' || slot === 'board' || slot === 'sign' || slot === 'box' || split) free = start + TURN;
        standing.set(slot, part);
        root.add(part.group);
        show(part);
      }
      write();

      if (whoDone && !boardUp) fixed.board = 0;
      if (named && !signUp) fixed.sign = 0;
      boardUp = whoDone; signUp = named;
      dials.door.to = whoDone && what ? (opened ? 2 : 1) : 0;
      dials.lid.to = want.box ? 1 : 0;
      dials.letter.to = posted ? (opened ? 2 : 1) : 0;
      dials.flag.to = opened && posted ? 1 : 0;
      if (!opened) since = 0;
      if (!opened || still) level = opened ? 2 : 1;
      tone(floor, level === 2 ? 1 : 0);
      if (still) {
        leaving.forEach(remove); leaving = [];
        standing.forEach(part => { part.age = Infinity; show(part); });
        for (const dial of DIALS) dial.now = dial.to;
        cleared = clock;
        people.forEach(person => {
          land(person);
          // The heads are where they will end up, like everything else, and do not swing round to it.
          const [yaw, pitch] = attention(person);
          person.yaw = { now: yaw, speed: 0 }; person.pitch = { now: pitch, speed: 0 };
          face(person); work(person);
        });
        dab = Infinity;
        fixed.board = fixed.sign = Infinity;
        view.far = { now: goal.far, speed: 0 }; view.x = { now: goal.x, speed: 0 };
        free = clock; built = clock - 9; idle = null;
      }
      const home = standing.get('building');
      if (home) { home.on = !posted ? -1 : still ? Infinity : Math.max(home.on, 0); light(home); }
      turnAll();
    },
    turn(to, reduced) {
      // Less far to the left, where the letterbox would come off the front of the ground.
      spin.held = to !== null;
      const most = (to ?? 0) < 0 ? .3 : .55;
      spin.to = to ? most * Math.tanh(to / most) : 0;
      if (reduced) { spin.yaw = spin.to; spin.speed = 0; }
    },
    idle() {
      const own = held.mover && kind === 'website' ? 'pointer' : held.mover && kind === 'planner' ? 'crane' : kind === 'app' && boardUp ? 'card' : null;
      const what = own && lastIdle !== own ? own : people.size ? 'look' : own;
      if (!what) return false;
      lastIdle = what;
      idle = { what, age: 0 };
      if (what === 'look') { const person = people.get(NAMES[nextLook++ % NAMES.length]); if (person) person.glance = 0; }
      return true;
    },
    step(seconds) {
      clock += seconds;
      let moving = false;
      const glide = (it: Glide, to: number, pace?: number) => { if (towards(it, to, seconds, pace)) moving = true; };
      for (const [slot, part] of standing) {
        if (part.age === Infinity) continue;
        // The last light waits until everything is built and the tools are down.
        if (slot === 'glow' && !ready()) { moving = true; continue; }
        melt();
        part.age += seconds;
        if (done(part)) part.age = Infinity;
        moving = true;
        show(part);
      }
      leaving = leaving.filter(part => {
        melt();
        moving = true;
        part.age += seconds;
        if (part.age >= (part.quick ? 0 : part.down === undefined ? LEAVE : part.down + SINK)) { remove(part); return false; }
        show(part);
        return true;
      });
      for (const dial of DIALS) {
        const gap = dial.to - dial.now;
        if (!gap || !mayTurn(dial)) continue;
        melt();
        dial.now += Math.sign(gap) * Math.min(Math.abs(gap), seconds / dial.seconds);
        moving = true;
      }
      for (const key of ['board', 'sign'] as const) {
        const part = standing.get(key);
        if (fixed[key] === Infinity || (part && part.age !== Infinity && part.age < .3)) continue;
        melt();
        fixed[key] += seconds;
        if (fixed[key] >= .6 || !part) fixed[key] = Infinity;
        moving = true;
      }
      // The lights wait until the building stands and the letter is in the box.
      const home = standing.get('building');
      if (home?.age === Infinity && home.on >= 0 && home.on !== Infinity && dials.letter.now >= 1) {
        melt();
        home.on += seconds;
        if (!light(home)) home.on = Infinity;
        moving = true;
      }
      if (dab < .3) { melt(); dab += seconds; moving = true; }
      for (const person of people.values()) {
        if (next(person)) { melt(); moving = true; advance(person, seconds); }
        if (person.glance < GLANCE) { person.glance += seconds; moving = true; }
        if (!person.legs.length && person.waved < WAVE) { melt(); person.waved += seconds; moving = true; }
        if (person.load && person.grip < GRIP) { melt(); person.grip += seconds; moving = true; }
        if (person.dropped < DROP) { melt(); person.dropped += seconds; moving = true; }
        if (work(person)) { melt(); moving = true; }
        const [yaw, pitch] = attention(person);
        if (yaw === person.yaw.now && pitch === person.pitch.now) continue;
        melt();
        for (const [it, to] of [[person.yaw, yaw], [person.pitch, pitch]] as const) {
          const { angle, velocity } = stepModelRotation(it.now, it.speed, to, seconds, false), there = Math.abs(to - angle) < .003 && Math.abs(velocity) < .02;
          Object.assign(it, there ? { now: to, speed: 0 } : { now: angle, speed: velocity });
          if (!there) moving = true;
        }
        face(person);
      }
      if (idle) {
        moving = true;
        if (idle.what !== 'look') melt();
        idle.age += seconds;
        if (idle.age >= 1.9) idle = null;
      }
      glide(view.far, goal.far); glide(view.x, goal.x);
      if (spin.held || spin.yaw || spin.to) {
        const { angle, velocity } = stepModelRotation(spin.yaw, spin.speed, spin.to, seconds, spin.held), there = Math.abs(spin.to - angle) < .001 && Math.abs(velocity) < .01;
        Object.assign(spin, there ? { yaw: spin.to, speed: 0 } : { yaw: angle, speed: velocity });
        if (!there) moving = true;
      }
      // Half way through the finish, with the door open and the letter in, the lights go up once.
      if (finished && level === 1) {
        moving = true;
        if (dials.letter.now >= 1.5) since += seconds;
        if (since >= .1) { melt(); level = 2; tone(floor, 1); if (home) light(home); }
      }
      turnAll();
      if (!moving) rest();
      return moving;
    },
  };
}

/** The lab page can hide the founders, so both can be seen. */
export const loadPlace = async () => createPlace(await siteFont(600), CREW && !/[?&]crew=off\b/.test(window.location.search));
