import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';

/*
 * The clay is worked by hand. A website is rolled out from left to right, an app
 * is pinched at the waist, and "something else" is pressed by three fingers. For
 * the first two every point goes from the old shape to the new in its own time,
 * so the change runs across the clay as a ridge.
 */

const { smoothstep, lerp, clamp } = THREE.MathUtils;

/** How long a roll or a pinch takes, and how much faster it is finished when something else is wanted already. */
const SECONDS = 0.5, HURRY = 3;
/** Out of the whole move: how much later the last points start, and how long each one takes. */
const ROLL = 0.6, PINCH = 0.45;
const span = (late: number) => 1 - late;
/** How far the clay swells where it is on its way. */
const RIDGE = 0.11, BULGE = 0.08;
/** One after the other, and how long each takes to go in. */
const APART = 0.12, PRESS = 0.18;
/** Three fingers of one hand, spread: where each goes in, which way it pushes, how it lies, how deep, how wide, and how much longer than wide. Two alike would look like eyes, and one on the edge like a bite. */
const THUMBS = [
  { at: [-0.46, 0.1, 0.6], way: [0.1, -0.05, -1], lies: [-0.25, 1, 0], deep: 0.11, wide: 0.15, long: 2.1 },
  { at: [-0.1, 0.26, 0.6], way: [0.05, -0.05, -1], lies: [0.05, 1, 0], deep: 0.125, wide: 0.16, long: 2.3 },
  { at: [0.28, 0.24, 0.6], way: [0, -0.05, -1], lies: [0.35, 1, 0], deep: 0.09, wide: 0.14, long: 2 },
] as const;

const ROLLED = 1, PINCHED = 2;
const MOVE: Partial<Record<Kind, number>> = { website: ROLLED, app: PINCHED };

export interface HandUniforms {
  /** How much of each shape there was before the move, and will be after it. The folder, the first, is not among them. */
  handWas: { value: number[] };
  handNow: { value: number[] };
  /** Which move (0 for none), how far along, and how much is left of it as the page is scrolled. */
  hand: { value: THREE.Vector3 };
  /** Half the clay's length along the move, before and after. */
  handHalf: { value: THREE.Vector2 };
  /** Where each thumb is, and how deep; which way it goes in; how it lies. */
  thumbs: { value: THREE.Vector4[] };
  thumbWay: { value: THREE.Vector3[] };
  thumbLies: { value: THREE.Vector3[] };
  /** One over its width squared, and how much of its length is taken out. */
  thumbSize: { value: THREE.Vector2[] };
}
const SHAPES_AT_MOST = 8;
export const handUniforms = (): HandUniforms => ({
  handWas: { value: Array(SHAPES_AT_MOST).fill(0) },
  handNow: { value: Array(SHAPES_AT_MOST).fill(0) },
  hand: { value: new THREE.Vector3() },
  handHalf: { value: new THREE.Vector2(1, 1) },
  thumbs: { value: THUMBS.map(() => new THREE.Vector4(0, 0, 0, 0)) },
  thumbWay: { value: THUMBS.map(({ way }) => new THREE.Vector3(...way).normalize()) },
  thumbLies: { value: THUMBS.map(({ way, lies }) => {
    const into = new THREE.Vector3(...way).normalize(), along = new THREE.Vector3(...lies);
    return along.addScaledVector(into, -along.dot(into)).normalize();
  }) },
  thumbSize: { value: THUMBS.map(({ wide, long }) => new THREE.Vector2(1 / (wide * wide), 1 - 1 / long)) },
});

const PARS_GLSL = `
uniform float handWas[MORPHTARGETS_COUNT];
uniform float handNow[MORPHTARGETS_COUNT];
uniform vec3 hand;
uniform vec2 handHalf;
uniform vec4 thumbs[3];
uniform vec3 thumbWay[3];
uniform vec3 thumbLies[3];
uniform vec2 thumbSize[3];
varying float vThumb;
// How far this point has come, and how fast that changes along the clay.
float handAt = 1.0, handWide = 1.0, handSlope = 0.0;
float handMix(int i) { return i == 0 ? morphTargetInfluences[0] : mix(handWas[i], handNow[i], handAt); }
`;
const NORMAL_GLSL = `
// Where it was and where it goes. A point's turn comes by its place in the new shape, so an edge arrives all at once.
bool rolled = hand.x < 1.5;
vec3 handFrom = position, handTo = position;
for (int i = 0; i < MORPHTARGETS_COUNT; i++) {
  float before = i == 0 ? morphTargetInfluences[0] : handWas[i], after = i == 0 ? before : handNow[i];
  if (before != 0.0 || after != 0.0) {
    vec3 there = getMorph(gl_VertexID, i, 0).xyz;
    handFrom += there * before;
    handTo += there * after;
  }
}
vec2 handPlace = handTo.xy / handHalf.y;
if (hand.x > 0.5) {
  float late = rolled ? ${ROLL.toFixed(2)} * (handPlace.x * 0.5 + 0.5) : ${PINCH.toFixed(2)} * handPlace.y * handPlace.y;
  float later = rolled ? ${(ROLL / 2).toFixed(2)} : ${(PINCH * 2).toFixed(2)} * handPlace.y;
  float takes = rolled ? ${span(ROLL).toFixed(2)} : ${span(PINCH).toFixed(2)};
  float on = clamp((hand.y - late) / takes, 0.0, 1.0);
  handAt = on * on * (3.0 - 2.0 * on);
  // Along the move the clay grows or shrinks mostly all over at once. From a narrow phone the
  // roll would run past the end, and a pinched pebble would stand up into the words above.
  handWide = smoothstep(0.0, 1.0, hand.y);
  if (rolled) handWide = mix(handWide, handAt, 0.3);
  handSlope = -6.0 * on * (1.0 - on) / takes * later / mix(handHalf.x, handHalf.y, handWide);
}
for (int i = 0; i < MORPHTARGETS_COUNT; i++) {
  float much = handMix(i);
  if (much != 0.0) objectNormal += getMorph(gl_VertexID, i, 1).xyz * much;
}`;
/*
 * Pushing a surface by `by * f(place)` leans its normal: with g the slope of f,
 * it becomes normal * (1 + by.g) - g * by.normal. Both the ridge and the thumbs
 * are such a push, so their shading is worked out and not guessed.
 */
const PLACE_GLSL = `
transformed = mix(handFrom, handTo, handAt);
vec3 handGoes = handTo - handFrom;
if (hand.x > 0.5) {
  if (rolled) {
    transformed.x = mix(handFrom.x, handTo.x, handWide);
    handGoes.x *= 0.3;
  } else {
    transformed.y = mix(handFrom.y, handTo.y, handWide);
    handGoes.y = 0.0;
    // From a wide slab the corners would stay behind as horns, so the sides come in a little all over.
    float own = handHalf.x > 0.9 ? 0.9 : 0.6;
    transformed.x = mix(handFrom.x, handTo.x, mix(handWide, handAt, own));
    handGoes.x *= own;
  }
}
objectNormal = normalize(objectNormal);
if (hand.x > 0.5) {
  float swell = hand.z * (rolled ? ${RIDGE.toFixed(3)} : ${BULGE.toFixed(3)} * handPlace.y * handPlace.y);
  vec3 along = rolled ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  // A roller pushes clay up, down and forward, not out over the ends.
  vec3 out1 = objectNormal * (rolled ? vec3(0.0, 1.0, 1.0) : vec3(1.0)) * swell;
  vec3 by = handGoes + out1 * 3.14159 * cos(handAt * 3.14159);
  transformed += out1 * sin(handAt * 3.14159);
  objectNormal = normalize(objectNormal * max(0.3, 1.0 + dot(by, along) * handSlope) - along * handSlope * dot(by, objectNormal));
}
vThumb = 0.0;
for (int i = 0; i < 3; i++) {
  // The roller and the pinch take the marks away as they pass.
  float deep = thumbs[i].w * (hand.x > 0.5 ? 1.0 - handAt : 1.0);
  if (deep <= 0.0) continue;
  vec3 off = transformed - thumbs[i].xyz;
  off -= thumbLies[i] * dot(off, thumbLies[i]) * thumbSize[i].y;
  float far = dot(off, off) * thumbSize[i].x;
  if (far > 9.0) continue;
  // A hollow, and round it the clay that was pushed out.
  float dip = (1.0 - far) * exp(-far);
  vec3 slope = off * 2.0 * thumbSize[i].x * (far - 2.0) * exp(-far);
  vec3 by = thumbWay[i] * deep;
  transformed += by * dip;
  objectNormal = normalize(objectNormal * max(0.3, 1.0 + dot(by, slope)) - slope * dot(by, objectNormal));
  vThumb += dip * deep * 6.0;
}`;

/** The clay's own shader, worked by hand. It goes in before the dent of the visitor's finger. */
export function withHands(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, uniforms: HandUniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <morphtarget_pars_vertex>', `#include <morphtarget_pars_vertex>${PARS_GLSL}`)
    .replace('#include <morphnormal_vertex>', NORMAL_GLSL)
    .replace('#include <morphtarget_vertex>', PLACE_GLSL);
  // This clay is very dark, so what the light does to a mark is helped along a little.
  shader.fragmentShader = 'varying float vThumb;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= 1.0 - 0.2 * clamp(vThumb, 0.0, 1.0);
    diffuseColor.rgb += vec3(0.014, 0.005, 0.034) * clamp(-vThumb * 7.0 - 0.25, 0.0, 1.0);`);
}

/** How far the hands have got. */
export function createHands({ position, uniforms, first, tap }: {
  position: THREE.BufferAttribute;
  uniforms: HandUniforms;
  /** Where the clay's own shapes begin among its sets of points. */
  first: number;
  /** A thumb goes in. */
  tap: () => void;
}) {
  // Each thumb is set down on the clay itself: on the point nearest to where it is aimed.
  const point = new THREE.Vector3(), aim = new THREE.Vector3();
  THUMBS.forEach(({ at }, k) => {
    aim.set(at[0], at[1], at[2]);
    let near = Infinity;
    for (let i = 0; i < position.count; i++) {
      const away = point.fromBufferAttribute(position, i).distanceToSquared(aim);
      if (away < near) { near = away; uniforms.thumbs.value[k].set(point.x, point.y, point.z, 0); }
    }
  });

  let move = 0, along = 1, was: number[] = [], clock = -1;
  const level = THUMBS.map(() => 0);

  return {
    /** A move is under way, and nothing else may start. */
    get busy() { return move > 0; },
    /** It is as good as there, and the clay can land. */
    get landing() { return move === 0 || along > 0.85; },
    /** Whether this kind is made by a move of its own. */
    moves: (kind: Kind | null) => Boolean(kind && MOVE[kind]),
    begin(kind: Kind | null, weights: number[], half: { was: THREE.Vector2; now: THREE.Vector2 }) {
      move = (kind && MOVE[kind]) || 0;
      along = move ? 0 : 1;
      was = weights;
      const axis = move === ROLLED ? 'x' : 'y';
      uniforms.handHalf.value.set(half.was[axis], half.now[axis]);
    },
    /** How much there is of shape `i`, on average over the clay. */
    weight: (i: number, target: number) => lerp(was[i], target, smoothstep(along, 0, 1)),
    /** Before the weights are asked for. `other`: it is to be something else, and is a pebble again. */
    step({ delta, cut, hurry, other }: { delta: number; cut: boolean; hurry: boolean; other: boolean }) {
      if (cut) move = 0;
      const before = move;
      if (move) {
        along += (delta / SECONDS) * (hurry ? HURRY : 1);
        if (along >= 1) { along = 1; move = 0; }
      }
      if (other) {
        const then = clock;
        clock = Math.max(0, clock) + delta;
        level.forEach((_, k) => {
          const since = clock - k * APART;
          if (!cut && since >= 0 && then - k * APART < 0) tap();
          // In a little too deep, and back.
          level[k] = cut ? 1 : smoothstep(since, 0, PRESS) + 0.16 * Math.sin(Math.PI * clamp((since - PRESS * 0.7) / 0.24, 0, 1));
        });
      } else {
        clock = -1;
        // A move rubs them out itself.
        if (cut || (before && !move)) level.fill(0);
        else if (!move) level.forEach((value, k) => { level[k] = Math.max(0, value - delta / 0.18); });
      }
    },
    /** After them: `left` is how much of a shape is left as the page is scrolled. */
    draw(weights: { value: number }[], target: (i: number) => number, left: number) {
      weights.forEach(({ value }, i) => {
        uniforms.handWas.value[first + i] = (move ? was[i] : value) * left;
        uniforms.handNow.value[first + i] = (move ? target(i) : value) * left;
      });
      uniforms.hand.value.set(move, along, left);
      level.forEach((value, k) => { uniforms.thumbs.value[k].w = value * THUMBS[k].deep * left; });
    },
  };
}
