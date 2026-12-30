import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';
import { loft, solid, vec, type FlatPoint, type Ramp } from '@/components/team/headKit';
import { UPGRADES } from '@/lib/upgrades';
import { Knock, SHAPES, SHUTTER, TILES } from './clayShapes';

/*
 * The small parts the clay puts on once it has its shape. They are fetched by
 * themselves, after the clay is up. Each kind has one group, made the first time
 * it is asked for, and hung on the model, which is scaled and turned every frame:
 * so only what is inside a group may move by itself.
 */

/** How long the parts take to go away, in seconds. */
const LEAVE = 0.18;

export interface PropsFrame {
  delta: number;
  /** What the clay is, or null when it is about to be something else. */
  kind: Kind | null;
  /** How far the clay has its shape, and how far the picture is open. */
  formed: number;
  shown: number;
  morph: number;
  /** Where the page is scrolled to, which `morph` follows. */
  scrolled: number;
  /** Reduced motion: no in-between. */
  cut: boolean;
}
interface Part {
  group: THREE.Group;
  /** What it adds to the outline, for the finger. */
  reach: THREE.Box3;
  /** `time` runs from the moment the clay has its shape. `away` goes from 0 to 1. */
  update(frame: PropsFrame, time: number, away: number): void;
  dispose(): void;
}
interface Scenery {
  model: THREE.Object3D;
  mesh: THREE.Mesh;
  scene: THREE.Scene;
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
  /** The picture on the clay for this kind, once it is loaded. */
  faceTexture: (kind: Kind) => THREE.Texture | undefined;
  /** How far each jersey has come off the page, which is drawn under it. */
  trays: { value: THREE.Vector4 };
  dent: { value: THREE.Vector3 };
  light: { value: THREE.Vector3 };
}

/** The contact page's own tones, for the parts that are cut and not moulded. */
const PURPLE: Ramp = ['#3b1591', '#6d2fe6', '#9b69ff'], FLAP: Ramp = ['#3b1591', '#5f25d4', '#8a55f5'];
const INK: Ramp = ['#0b0a12', '#1d1b27', '#3d3a4e'], SLATE: Ramp = ['#14121c', '#2b2838', '#4a465e'];
const LILAC: Ramp = ['#a593b4', '#d8cbe3', '#ffffff'], STONE: Ramp = ['#8f7aa3', '#c3b3d1', '#e4dbec'];

/** The clay's own grain, for parts moulded from it. */
export const GRAIN_GLSL = `
  vec3 grainCell = floor(vClayPosition * 460.0);
  float clayGrain = fract(sin(dot(grainCell, vec3(12.9898, 78.233, 45.164))) * 43758.5453) - 0.5;
  diffuseColor.rgb = diffuseColor.rgb * (1.0 + clayGrain * 0.44) + clayGrain * 0.05 * normalize(diffuseColor.rgb + 0.0001);
`;

/** Cut parts joined into one draw. `mark` says which part a point belongs to. */
function join(parts: { root: THREE.Object3D; mark: readonly [number, number] }[]) {
  const at: number[] = [], tone: number[] = [], marks: number[] = [];
  for (const { root, mark } of parts) root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    at.push(...part.geometry.attributes.position.array);
    tone.push(...part.geometry.attributes.color.array);
    for (let i = 0; i < part.geometry.attributes.position.count; i++) marks.push(...mark);
    part.geometry.dispose(); part.material.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  geometry.setAttribute('mark', new THREE.Float32BufferAttribute(marks, 2));
  return geometry;
}

/** A small moulded slab with round corners and a soft front edge. Its middle is the middle of its front. */
function pad(width: number, height: number, corner: number, thick: number, bevel: number) {
  const at: number[] = [], normals: number[] = [], index: number[] = [], STEPS = 4, count = STEPS * 4 + 4;
  // From the back edge, up the side and over the front edge: how far in, how deep, and how far it faces the front.
  const rings = [[0, -thick, 0], [0, -bevel, 0], [bevel * 0.3, -bevel * 0.3, Math.PI / 4], [bevel, 0, Math.PI / 2]];
  for (const [inset, z, lean] of rings) for (let i = 0; i < count; i++) {
    const quarter = Math.floor(i / (STEPS + 1)), angle = (quarter + (i % (STEPS + 1)) / STEPS) * Math.PI / 2;
    const sx = quarter === 0 || quarter === 3 ? 1 : -1, sy = quarter < 2 ? 1 : -1, x = Math.cos(angle), y = Math.sin(angle);
    at.push(sx * (width / 2 - corner) + x * (corner - inset), sy * (height / 2 - corner) + y * (corner - inset), z);
    normals.push(x * Math.cos(lean), y * Math.cos(lean), Math.sin(lean));
  }
  for (let ring = 0; ring < rings.length - 1; ring++) for (let i = 0; i < count; i++) {
    const a = ring * count + i, b = ring * count + (i + 1) % count;
    index.push(a, b, b + count, a, b + count, a + count);
  }
  const front = (rings.length - 1) * count;
  for (let i = 1; i < count - 1; i++) index.push(front, front + i, front + i + 1);
  // The back shares the side's points: it is only seen edge on.
  for (let i = 1; i < count - 1; i++) index.push(0, i + 1, i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Cut parts keep the tone they were given. No tone mapping: these are the contact page's colours, and must stay so. */
const CUT_GLSL = 'varying vec3 vTone; void main() { gl_FragColor = vec4(vTone, 1.0);\n#include <colorspace_fragment>\n}';

/** The awning, after the contact page's shop: seven sloped stripes, each with a cut flap, on a dark rail. */
const AWNING = { half: 0.95, stripes: 7, back: vec(0, 0.74, 0.02), front: vec(0, 0.52, 0.24) };
/** A stripe starts this long after the one on its left, and takes this long. The rail comes up first. */
const STRIPE = { wait: 0.05, gap: 0.035, drop: 0.18, swing: 0.3 };
function awning() {
  const { half, stripes, back, front } = AWNING, wide = half * 2 / stripes;
  // Dark behind the pale stripes, or their tops would be lost on the white page.
  const box = (x: number, y0: number, y1: number, z0: number, z1: number) =>
    loft([y0, y1].map(y => [vec(-x, y, z1), vec(x, y, z1), vec(x, y, z0), vec(-x, y, z0)]));
  const parts: { root: THREE.Object3D; mark: readonly [number, number] }[] = [{ root: solid(box(half + 0.012, 0.56, 0.775, -0.045, 0.025), INK), mark: [-1, 0] }];
  for (let i = 0; i < stripes; i++) {
    const a = -half + i * wide, b = a + wide, pale = i % 2 === 1;
    const slab = [a, b].map(x => [vec(x, back.y, back.z), vec(x, front.y, front.z), vec(x, front.y - 0.045, front.z - 0.02), vec(x, back.y - 0.075, back.z)]);
    parts.push({ root: solid(loft(slab), pale ? LILAC : PURPLE), mark: [i, 0] });
    const cut: FlatPoint[] = [[0, 0.004], [0, -0.042], [0.29, -0.08], [0.71, -0.08], [1, -0.042], [1, 0.004]];
    const flap = [front.z - 0.026, front.z + 0.008].map(z => cut.map(([x, y]) => vec(a + x * wide, front.y + y, z)));
    parts.push({ root: solid(loft(flap), pale ? STONE : FLAP), mark: [i, 1] });
  }
  const uniforms = { time: { value: 0 }, unrolled: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 color;
      attribute vec2 mark;
      uniform float time;
      uniform float unrolled;
      varying vec3 vTone;
      vec2 turn(vec2 at, float by) { float c = cos(by), s = sin(by); return vec2(at.x * c + at.y * s, at.y * c - at.x * s); }
      // Arrives, goes a few hundredths past, and comes back.
      float settle(float t) { float b = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + 2.3 * b * b * b + 1.3 * b * b; }
      void main() {
        vTone = color;
        vec3 at = position;
        float rail = smoothstep(0.0, 0.1, time) * smoothstep(0.0, 0.4, unrolled);
        if (mark.x >= 0.0) {
          float t = (time - ${STRIPE.wait} - mark.x * ${STRIPE.gap}) / ${STRIPE.drop};
          vec2 back = vec2(${AWNING.back.z}, ${AWNING.back.y}), front = vec2(${AWNING.front.z}, ${AWNING.front.y});
          vec2 on = at.zy;
          // The flap swings once on the front edge after its stripe has landed.
          float swing = clamp((t - 0.75) * ${(STRIPE.drop / STRIPE.swing).toFixed(3)}, 0.0, 1.0);
          float loose = t > 0.75 ? sin(swing * 6.2832) * (1.0 - swing) * (1.0 - swing) : 0.0;
          if (mark.y > 0.5) on = front + turn(on - front, -0.9 * loose);
          // It is let out of the rail held high, and drops.
          float held = 0.72 * (1.0 - settle(t)) + 0.5 * (1.0 - unrolled);
          on = back + turn((on - back) * smoothstep(0.0, 0.6, t) * unrolled, -held);
          at.zy = on;
        }
        // Narrower inside the clay, or its ends would show past the round corners.
        at.x *= 0.9 + 0.1 * smoothstep(0.0, 0.5, rail);
        at.y -= 0.2 * (1.0 - rail);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: CUT_GLSL,
  });
  return { mesh: new THREE.Mesh(join(parts), material), uniforms };
}

/** Where the trays start, level with the page, and how far they come out. They rise a little, so the names under them stay clear. */
const TRAY = { from: 0.0655, out: 0.09, thick: 0.05, rim: 0.011, lift: 0.016 };

function shopfront({ mesh, faceTexture, trays: drawn, dent, light }: Scenery): Part {
  const group = new THREE.Group(), cover = awning(), picture = SHAPES.window.picture;
  group.add(cover.mesh);

  const size = new THREE.Vector2(TILES.width, TILES.height);
  const uniforms = { picture: { value: null as THREE.Texture | null }, pageLight: light, outBy: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const clay = (mesh.material as THREE.MeshPhysicalMaterial).clone();
  clay.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform vec4 outBy;\nvarying vec3 vClayPosition;\nvarying vec2 vPage;\nvarying float vOut;\nvarying vec3 vFacing;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPage = vec2(instanceMatrix[3].x, ${TILES.y.toFixed(4)});
        vClayPosition = position + vec3(vPage, 0.0);
        vOut = outBy[gl_InstanceID];
        vFacing = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));`);
    shader.fragmentShader = `uniform sampler2D picture;\nuniform vec3 pageLight;\nvarying vec3 vClayPosition;\nvarying vec2 vPage;\nvarying float vOut;\nvarying vec3 vFacing;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN_GLSL}`)
      // After the light and the tone mapping, so the jersey is the one on the page.
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        vec2 fromMiddle = vClayPosition.xy - vPage;
        // The clay rim is pressed up round the picture as the tray leaves the page.
        vec2 past = abs(fromMiddle) - vec2(${(size.x / 2).toFixed(4)}, ${(size.y / 2).toFixed(4)}) + ${TRAY.rim.toFixed(4)} * clamp(vOut, 0.0, 1.0) + 0.012;
        float edge = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - 0.012;
        float soft = max(fwidth(edge), 0.0001);
        vec2 on = (vClayPosition.xy - vec2(0.0, ${picture.y})) / vec2(${picture.width.toFixed(3)}, ${picture.height.toFixed(3)}) + 0.5;
        vec3 page = texture2D(picture, on).rgb * (0.9 + 0.12 * max(dot(normalize(vFacing), normalize(pageLight)), 0.0));
        // The rim stands a little proud and shades the top and the left of what is in it.
        page *= 1.0 - 0.3 * clamp(vOut, 0.0, 1.0) * exp(min(edge, 0.0) * 130.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, page, (1.0 - smoothstep(-soft, 0.0, edge)) * step(-0.0085, vClayPosition.z));`);
  };
  clay.customProgramCacheKey = () => 'jersey-trays';
  const trays = new THREE.InstancedMesh(pad(size.x, size.y, 0.022, TRAY.thick, 0.008), clay, TILES.x.length);
  // They only ever move by a little.
  trays.frustumCulled = false;
  group.add(trays);
  const springs = TILES.x.map(() => new Knock()), place = new THREE.Matrix4(), depth = SHAPES.window.depth;

  return {
    group,
    reach: new THREE.Box3(vec(-AWNING.half, 0.44, -depth), vec(AWNING.half, 0.775, AWNING.front.z)),
    update({ shown, delta, cut }, time, away) {
      cover.uniforms.time.value = cut ? 9 : time;
      cover.uniforms.unrolled.value = 1 - away * away * (3 - 2 * away);
      const map = faceTexture('store');
      uniforms.picture.value = map ?? null;
      // Back on the page before it closes over them.
      const home = 1 - THREE.MathUtils.smoothstep(away, 0, 0.5), { x: dx, y: dy, z: deep } = dent.value;
      TILES.x.forEach((x, i) => {
        const spring = springs[i];
        const forward = map && shown > 0.8 + i * 0.066;
        if (cut) spring.cut(forward ? 1 : 0);
        else if (away >= 1) spring.cut(0);
        else spring.step(delta, forward ? 1 : 0);
        const out = Math.max(0, spring.value * home);
        // A finger on the clay takes the trays under it down too.
        const sunk = deep * Math.exp(-((x - dx) ** 2 + (TILES.y - dy) ** 2) / 0.09);
        const z = Math.max(TRAY.from, TRAY.from + TRAY.out * out - sunk);
        // One still in the page is not drawn: the page has it, and may not be open that far.
        const there = out > 0.001 ? 1 : 0;
        trays.setMatrixAt(i, place.makeScale(there, there, there).setPosition(x, TILES.y + TRAY.lift * out, z));
        drawn.value.setComponent(i, out);
        uniforms.outBy.value.setComponent(i, out);
      });
      trays.instanceMatrix.needsUpdate = true;
      trays.visible = springs.some(({ value }) => value * home > 0.001);
    },
    dispose() {
      cover.mesh.geometry.dispose(); cover.mesh.material.dispose();
      trays.geometry.dispose(); clay.dispose(); trays.dispose();
      drawn.value.set(0, 0, 0, 0);
    },
  };
}

/** The camera's top, after the contact page's camera. Everything stands on the clay's top edge and goes down into it. */
const TOP = { foot: 0.525, gap: 0.05, rise: 0.18, dip: 0.035 };
/** Arrives, goes a few hundredths past, and comes back. */
const settle = (t: number) => { const b = THREE.MathUtils.clamp(t, 0, 1) - 1; return 1 + 2.3 * b * b * b + 1.3 * b * b; };
/** Turned on a wheel: [height, radius] from the foot up. */
const turned = (x: number, z: number, profile: readonly FlatPoint[], ramp: Ramp, sides: number) => solid(loft(profile.map(([y, r]) =>
  Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * Math.PI * 2; return vec(x + Math.cos(a) * r, y, z + Math.sin(a) * r); }))), ramp);
/** A block with its upright edges cut off: [height, half its width, half its depth, how much is cut] from the foot up. */
const block = (x: number, z: number, profile: readonly (readonly [number, number, number, number])[], ramp: Ramp) => solid(loft(profile.map(([y, w, d, cut]) =>
  ([[w - cut, d], [w, d - cut], [w, cut - d], [w - cut, -d], [cut - w, -d], [-w, cut - d], [-w, d - cut], [cut - w, d]] as const).map(([a, b]) => vec(x + a, y, z + b)))), ramp);

function camera(): Part {
  const { foot } = TOP, finder = -0.26, dial = 0.34, button = 0.7;
  const parts: { root: THREE.Object3D; mark: readonly [number, number] }[] = [
    // The finder: a hump with a roof, an eyepiece and a shoe for a flash.
    { root: block(finder, 0, [[foot, 0.29, 0.09, 0.02], [0.56, 0.3, 0.125, 0.03], [0.665, 0.285, 0.125, 0.03], [0.765, 0.17, 0.08, 0.02]], INK), mark: [0, 0] },
    { root: block(finder, 0.115, [[0.575, 0.15, 0.045, 0.02], [0.7, 0.14, 0.045, 0.02]], SLATE), mark: [0, 0] },
    { root: block(finder, 0.12, [[0.6, 0.105, 0.05, 0.005], [0.677, 0.105, 0.05, 0.005]], LILAC), mark: [0, 0] },
    { root: block(finder, 0, [[0.76, 0.1, 0.06, 0.01], [0.8, 0.1, 0.06, 0.01]], SLATE), mark: [0, 0] },
    { root: turned(dial, 0, [[foot, 0.085], [0.562, 0.09], [0.57, 0.155], [0.645, 0.155], [0.665, 0.135]], SLATE, 12), mark: [1, 0] },
    { root: turned(dial, 0, [[0.66, 0.085], [0.695, 0.075]], PURPLE, 8), mark: [1, 0] },
    { root: turned(button, 0, [[foot, 0.085], [0.6, 0.1], [0.615, 0.085]], INK, 8), mark: [2, 0] },
    { root: turned(button, 0, [[0.58, 0.066], [0.665, 0.066], [0.68, 0.05]], PURPLE, 8), mark: [2, 1] },
  ];
  const uniforms = { risen: { value: new THREE.Vector3() }, dip: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 color;
      attribute vec2 mark;
      uniform vec3 risen;
      uniform float dip;
      varying vec3 vTone;
      void main() {
        vTone = color;
        vec3 at = position;
        float up = mark.x < 0.5 ? risen.x : mark.x < 1.5 ? risen.y : risen.z;
        at.y = ${foot} + (at.y - ${foot}) * up - mark.y * dip;
        // Thinner than the clay while it is still in it.
        at.z *= 0.6 + 0.4 * clamp(up * 2.0, 0.0, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: CUT_GLSL,
  });
  const mesh = new THREE.Mesh(join(parts), material), group = new THREE.Group();
  group.add(mesh);
  const { smoothstep } = THREE.MathUtils;
  return {
    group,
    reach: new THREE.Box3(vec(-0.56, 0.5, -0.125), vec(0.8, 0.8, 0.16)),
    update({ shown, cut }, time, away) {
      const stay = 1 - away * away * (3 - 2 * away);
      // The button first: it is about to be pressed.
      for (let i = 0; i < 3; i++) uniforms.risen.value.setComponent(i, (cut ? 1 : settle((time - (2 - i) * TOP.gap) / TOP.rise)) * stay);
      // Down just before the blades part, and up again as they do.
      uniforms.dip.value = cut || away > 0 ? 0 : TOP.dip * smoothstep(shown, SHUTTER.there, SHUTTER.press) * (1 - smoothstep(shown, SHUTTER.press + 0.06, 0.6));
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}

/** What each kind puts on. A kind that is switched off, or has nothing, is as it always was. */
const MAKE: Partial<Record<Kind, (scenery: Scenery) => Part>> = {
  ...(UPGRADES.shopfront && { store: shopfront }),
  ...(UPGRADES.camera && { renders: camera }),
};

export function createProps(scenery: Scenery) {
  const { model, renderer, scene, camera } = scenery;
  const made = new Map<Kind, Part & { ready: boolean }>();
  let on: Kind | null = null, away = 1, time = 0, gone = false;
  const make = (kind: Kind) => {
    const build = MAKE[kind];
    if (!build || made.has(kind)) return;
    const part = Object.assign(build(scenery), { ready: false });
    made.set(kind, part);
    part.group.visible = false;
    // Fingers are met by `hit`, never by the triangles.
    part.group.traverse(child => { child.raycast = () => {}; });
    model.add(part.group);
    // Made ready beside the drawing, so the first frame with it is not a slow one.
    renderer.compileAsync(part.group, camera, scene).catch(() => {}).then(() => { if (!gone) part.ready = true; });
  };
  return {
    /** From 0, everything out, to 1, everything put away. The clay waits for 1 before it changes. */
    get away() { return away; },
    has: (kind: Kind | null) => Boolean(kind && MAKE[kind]),
    /** Makes a kind's parts ahead of time. */
    make,
    update(frame: PropsFrame) {
      const { kind, formed, morph, scrolled, delta, cut } = frame;
      if (kind) make(kind);
      const stay = Boolean(kind && made.get(kind)?.ready && scrolled <= 0.005 && (away < 1 ? kind === on : formed > 0.94 && morph < 0.06));
      if (stay && away >= 1) { on = kind; away = 0; time = 0; }
      else if (stay) { away = cut ? 0 : Math.max(0, away - delta / LEAVE); time += delta; }
      else away = cut ? 1 : Math.min(1, away + delta / LEAVE);
      made.forEach((part, of) => {
        const shown = of === on && away < 1;
        if (shown || part.group.visible) part.update(frame, time, shown ? away : 1);
        part.group.visible = shown;
      });
    },
    /** Whether a finger is on one of the parts. The ray is in the model's own axes. */
    hit: (ray: THREE.Ray) => Boolean(on && away < 0.5 && ray.intersectsBox(made.get(on)!.reach)),
    /** Grows the clay's box by what is out. */
    fit(box: THREE.Box3) { if (on && away < 0.5) box.union(made.get(on)!.reach); },
    dispose() {
      gone = true;
      made.forEach(part => { part.dispose(); model.remove(part.group); });
      made.clear();
    },
  };
}
export type ClayProps = ReturnType<typeof createProps>;
