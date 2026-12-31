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
  /** From this point of the scroll up, the clay is as good as its shape. */
  near: number;
  /** The visitor asked for this kind. In the opening show nobody has. */
  chosen: boolean;
  /** Reduced motion: no in-between. */
  cut: boolean;
}
interface Part {
  group: THREE.Group;
  /** What it adds to the outline, for the finger. */
  reach: THREE.Box3;
  /** Its outermost corners, where they are now. They stay on the canvas however it is turned. */
  corners?: THREE.Vector3[];
  /** `time` runs from the moment the clay has its shape. `away` goes from 0 to 1. */
  update(frame: PropsFrame, time: number, away: number, /** It is only back from the folder. */ again: boolean): void;
  /** What a visitor can do with it, if anything. Rays are in the model's own axes. */
  grab?(ray: THREE.Ray): boolean;
  slide?(ray: THREE.Ray): void;
  /** Let go, after a tap or a drag. */
  drop?(tap: boolean): void;
  hover?(ray: THREE.Ray | null): void;
  /** A key held with shift. Gives back what a screen reader should say, or null if the key is not for it. */
  key?(name: string): string | null;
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
  const behind = rings.length * count;
  for (let i = 0; i < count; i++) { at.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); normals.push(0, 0, -1); }
  for (let i = 1; i < count - 1; i++) index.push(behind, behind + i + 1, behind + i);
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
/** A stripe starts this long after the one on its left, and takes this long. */
/** Its pale stripes: clay too, and not as white as the page they are on. */
const CREAM: Ramp = ['#a593b4', '#d3c5e0', '#f1e9f8'];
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
    parts.push({ root: solid(loft(slab), pale ? CREAM : PURPLE), mark: [i, 0] });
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
      varying vec3 vClayPosition;
      vec2 turn(vec2 at, float by) { float c = cos(by), s = sin(by); return vec2(at.x * c + at.y * s, at.y * c - at.x * s); }
      // Arrives, goes a few hundredths past, and comes back.
      float settle(float t) { float b = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + 2.3 * b * b * b + 1.3 * b * b; }
      void main() {
        vTone = color;
        vClayPosition = position;
        vec3 at = position;
        float rail = smoothstep(0.0, 0.1, time) * smoothstep(0.0, 0.4, unrolled);
        // The rail grows from the left with the stripes, and is never seen before them.
        if (mark.x < 0.0) {
          float grown = clamp((time - ${(STRIPE.wait + 0.008).toFixed(3)}) / ${(STRIPE.gap * AWNING.stripes).toFixed(3)}, 0.0, 1.0);
          at.x = min(at.x, mix(${(-AWNING.half - 0.012).toFixed(3)}, ${(AWNING.half + 0.012).toFixed(3)}, grown));
          if (grown <= 0.0) at = vec3(0.0);
        }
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
          // Still rolled up it is only a thread, and would run ahead of the rail.
          if (t < 0.2) at = vec3(0.0);
        }
        // Narrower inside the clay, or its ends would show past the round corners.
        at.x *= 0.9 + 0.1 * smoothstep(0.0, 0.5, rail);
        at.y -= 0.2 * (1.0 - rail);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    // The same grain as the clay it is fixed to, and a little darker towards the rail and the cut edge, as if it were moulded.
    fragmentShader: `varying vec3 vTone;
      varying vec3 vClayPosition;
      void main() {
        vec4 diffuseColor = vec4(vTone, 1.0);
        // On the pale stripes the clay's full grain would look like dirt.
        float pale = smoothstep(0.3, 0.6, vTone.g);
        vec3 plain = diffuseColor.rgb;
        ${GRAIN_GLSL}
        diffuseColor.rgb = mix(plain, diffuseColor.rgb, mix(0.8, 0.3, pale));
        float down = ${AWNING.back.y.toFixed(3)} - vClayPosition.y;
        diffuseColor.rgb *= 1.0 - 0.3 * exp(-max(down, 0.0) * 26.0) - 0.16 * smoothstep(0.12, 0.3, down);
        gl_FragColor = diffuseColor;
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new THREE.Mesh(join(parts), material), uniforms };
}

/** Where the trays start, level with the page, and how far they come out. They rise a little, so the names under them stay clear. */
const TRAY = { from: 0.0655, out: 0.09, thick: 0.05, rim: 0.004, lift: 0.016 };

function shopfront({ mesh, faceTexture, trays: drawn, dent, light }: Scenery): Part {
  const group = new THREE.Group(), cover = awning(), picture = SHAPES.window.picture;
  group.add(cover.mesh);

  const size = new THREE.Vector2(TILES.width, TILES.height);
  const uniforms = { picture: { value: null as THREE.Texture | null }, pageLight: light, outBy: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const clay = (mesh.material as THREE.MeshPhysicalMaterial).clone();
  // Pale clay: a dark rim makes four boxes of them.
  clay.color.set('#c9b3dd');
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

  const rolled = [vec(-AWNING.half, 0.6, 0.06), vec(AWNING.half, 0.6, 0.06)].flatMap(at => [at, at, at]);
  const out = [-1, 1].flatMap(side => [vec(side * (AWNING.half + 0.012), 0.775, -0.045), vec(side * (AWNING.half + 0.012), 0.775, 0.025), vec(side * AWNING.half, 0.44, AWNING.front.z + 0.01)]);
  const corners = rolled.map(at => at.clone());
  return {
    group,
    corners,
    reach: new THREE.Box3(vec(-AWNING.half, 0.44, -depth), vec(AWNING.half, 0.775, AWNING.front.z)),
    update({ shown, delta, cut }, time, away) {
      cover.uniforms.time.value = cut ? 9 : time;
      cover.uniforms.unrolled.value = 1 - away * away * (3 - 2 * away);
      const unrolled = cover.uniforms.unrolled.value * (cut ? 1 : THREE.MathUtils.smoothstep(time, 0, 0.3));
      corners.forEach((corner, i) => corner.lerpVectors(rolled[i], out[i], unrolled));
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

/** The same, standing out from the camera's face: [how far out, radius]. */
const faced = (x: number, y: number, profile: readonly FlatPoint[], ramp: Ramp, sides: number) => solid(loft(profile.map(([z, r]) =>
  Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * Math.PI * 2; return vec(x + Math.cos(a) * r, y + Math.sin(a) * r, z); }))), ramp);
/** The lens, on the side turned away: how far it stands out, where its middle is, under the finder, and its widest ring. */
const LENS = { x: -0.3, y: -0.02, out: 0.36, wide: 0.405 };
/** Cut facing us, so the light falls on it as on the rest once it is turned round, and then put on the other side. */
function lens() {
  const { x, y, out, wide } = LENS, back = SHAPES.camera.depth - 0.03;
  const parts = [
    faced(-x, y, [[back, wide], [0.135, wide], [0.152, 0.385]], SLATE, 12),
    faced(-x, y, [[back, 0.345], [0.26, 0.345]], INK, 12),
    faced(-x, y, [[0.18, 0.366], [0.212, 0.366]], PURPLE, 12),
    // The front ring, and from its edge back down to the glass.
    faced(-x, y, [[0.245, 0.366], [out - 0.018, 0.366], [out, 0.345], [out, 0.285], [0.295, 0.235]], SLATE, 12),
    faced(-x, y, [[0.28, 0.232], [0.318, 0.175], [0.336, 0.085]], PURPLE, 8),
    faced(-x - 0.085, y + 0.09, [[0.3, 0.034], [0.34, 0.028]], LILAC, 4),
  ];
  for (const { children } of parts) (children[0] as THREE.Mesh).geometry.rotateY(Math.PI);
  return parts;
}
function camera(): Part {
  const { foot } = TOP, finder = -0.3, dial = 0.34, button = 0.72, grip = 0.82, BACK = SHAPES.camera.depth;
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
    // On the grip beside the picture: a wheel for the thumb, and two small buttons.
    { root: faced(grip, 0.02, [[BACK - 0.03, 0.082], [BACK + 0.02, 0.082], [BACK + 0.032, 0.07]], SLATE, 12), mark: [3, 0] },
    { root: faced(grip, 0.02, [[BACK + 0.02, 0.036], [BACK + 0.045, 0.032]], PURPLE, 8), mark: [3, 0] },
    ...[0.24, -0.24].map(y => ({ root: faced(grip, y, [[BACK - 0.03, 0.036], [BACK + 0.018, 0.034], [BACK + 0.026, 0.026]], INK, 8), mark: [3, 0] as const })),
    ...lens().map(root => ({ root, mark: [4, 0] as const })),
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
        if (mark.x > 3.5) at.z = -0.05 + (at.z + 0.05) * up;
        else if (mark.x > 2.5) at.z -= 0.08 * (1.0 - up);
        else {
          at.y = ${foot} + (at.y - ${foot}) * up - mark.y * dip;
          // Thinner than the clay while it is still in it.
          at.z *= 0.6 + 0.4 * clamp(up * 2.0, 0.0, 1.0);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: CUT_GLSL,
  });
  const mesh = new THREE.Mesh(join(parts), material), group = new THREE.Group();
  group.add(mesh);
  const { smoothstep } = THREE.MathUtils;
  const corners = [-1, 1].flatMap(side => [-1, 1].map(up => vec(LENS.x + side * LENS.wide, LENS.y + up * LENS.wide, 0)));
  return {
    group,
    corners,
    reach: new THREE.Box3(vec(-0.56, 0.5, -0.125), vec(0.8, 0.8, 0.16)),
    update({ shown, cut }, time, away) {
      const stay = 1 - away * away * (3 - 2 * away);
      // The button first: it is about to be pressed.
      for (let i = 0; i < 3; i++) uniforms.risen.value.setComponent(i, (cut ? 1 : settle((time - (2 - i) * TOP.gap) / TOP.rise)) * stay);
      for (const corner of corners) corner.z = -LENS.out * uniforms.risen.value.z;
      // Down just before the blades part, and up again as they do.
      uniforms.dip.value = cut || away > 0 ? 0 : TOP.dip * smoothstep(shown, SHUTTER.there, SHUTTER.press) * (1 - smoothstep(shown, SHUTTER.press + 0.06, 0.6));
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}

/**
 * The room: a floor folds down out of the slab, which is its back wall, and a side wall with a window stands up from
 * the floor. `top` is the height of the floor, `long` how far it comes out from the middle of the wall. The grid is
 * `across` by `deep` squares, and starts clear of the wall.
 */
const ROOM = { half: 0.95, top: -0.505, long: 0.84, thick: 0.06, across: 4, deep: 2, square: { x: 0.44, z: 0.36 }, back: 0.08 };
/** The side wall: how high and how thick, and its window, from the back wall outwards and from the floor up. */
const SIDE = { high: 1.05, thick: 0.05, from: 0.055, window: { left: 0.22, right: 0.66, low: 0.36, high: 0.84, bar: 0.03 } };
/** In seconds, from the moment the clay has its shape. */
const PLAN = { fall: 0.28, stand: 0.22, stood: 0.5, score: 0.24, scored: 0.54, chair: 0.5, land: 0.68, turn: 0.7, hop: 1.05, back: 1.42 };
/** Where the visitor left the chair. Kept while the page is open, and sent nowhere. `turn` counts quarters. */
const seat = { column: ROOM.across - 2, row: ROOM.deep - 1, turn: 0 };
/** The chair has been moved or turned by the visitor. Until then it shows that it can be, with a hop to the next square and back. */
let known = false;
const columnAt = (column: number) => (column + 0.5 - ROOM.across / 2) * ROOM.square.x;
const rowAt = (row: number) => ROOM.back + (row + 0.5) * ROOM.square.z;
const FACING = ['front', 'right', 'back', 'left'];

/** The planner's armchair from the contact page. A facet is given its tone as it is cut, so it is cut four times, once for each quarter it can be turned: `tone0` to `tone3`. */
function armchair() {
  /** [height, half its width, half its depth, how much is cut off its corners, how far back it leans], from the foot up. */
  type Ring = readonly [number, number, number, number, number?];
  const PIECES: { x: number; z: number; rings: readonly Ring[]; ramp: Ramp }[] = [
    ...[-0.1, 0.1].flatMap(x => [-0.085, 0.085].map(z => ({ x, z, rings: [[0, 0.011, 0.011, 0.003], [0.04, 0.017, 0.017, 0.003]] as Ring[], ramp: INK }))),
    { x: 0, z: 0, rings: [[0.035, 0.115, 0.108, 0.01], [0.09, 0.115, 0.108, 0.01]], ramp: STONE },
    { x: 0, z: 0.016, rings: [[0.08, 0.088, 0.094, 0.012], [0.112, 0.09, 0.1, 0.014], [0.13, 0.078, 0.086, 0.014]], ramp: LILAC },
    { x: 0, z: -0.088, rings: [[0.06, 0.115, 0.03, 0.01], [0.235, 0.118, 0.028, 0.014, 0.022], [0.265, 0.098, 0.018, 0.01, 0.026]], ramp: LILAC },
    ...[-0.115, 0.115].map(x => ({ x, z: 0, rings: [[0.03, 0.024, 0.114, 0.008], [0.155, 0.026, 0.118, 0.01], [0.172, 0.018, 0.108, 0.008]] as Ring[], ramp: STONE })),
    { x: 0, z: -0.038, rings: [[0.126, 0.052, 0.016, 0.008], [0.165, 0.062, 0.022, 0.012, 0.006], [0.212, 0.05, 0.012, 0.008, 0.016]], ramp: PURPLE },
  ];
  const at: number[] = [], tones: number[][] = [[], [], [], []];
  tones.forEach((tone, quarter) => PIECES.forEach(({ x, z, rings, ramp }) => {
    const cut = solid(loft(rings.map(([y, w, d, c, lean = 0]) => ([[w - c, d], [w, d - c], [w, c - d], [w - c, -d], [c - w, -d], [-w, c - d], [-w, d - c], [c - w, d]] as const)
      .map(([a, b]) => vec(x + a, y, z + b - lean).applyAxisAngle(THREE.Object3D.DEFAULT_UP, quarter * Math.PI / 2)))), ramp).children[0] as THREE.Mesh;
    tone.push(...cut.geometry.attributes.color.array);
    if (!quarter) at.push(...cut.geometry.attributes.position.array);
    cut.geometry.dispose(); (cut.material as THREE.Material).dispose();
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  tones.forEach((tone, i) => geometry.setAttribute(`tone${i}`, new THREE.Float32BufferAttribute(tone, 3)));
  /** How much of each of the four it shows, so the light stays where it is while the chair turns. */
  const lit = { value: new THREE.Vector4(1, 0, 0, 0) };
  /** How much of it, from the foot up, has gone down into the floor. */
  const sunk = { value: -1 };
  const material = new THREE.ShaderMaterial({
    uniforms: { lit, sunk },
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 tone0, tone1, tone2, tone3;
      uniform vec4 lit;
      varying vec3 vTone;
      varying float vUp;
      void main() {
        vUp = position.y;
        vTone = tone0 * lit.x + tone1 * lit.y + tone2 * lit.z + tone3 * lit.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float sunk; varying float vUp; ${CUT_GLSL.replace('{', '{ if (vUp < sunk) discard;')}`,
  });
  return { mesh: new THREE.Mesh(geometry, material), lit, sunk };
}

/** The side wall, standing: its inner face at 0, `y` out from the back wall, and up towards -z, as in the folded floor. */
function sideWall() {
  const { high, thick, from, window: { left, right, low, high: top, bar } } = SIDE, far = ROOM.long - 0.02, corner = 0.05, soft = 0.012;
  const outline = new THREE.Shape();
  outline.moveTo(from, 0).lineTo(far, 0).lineTo(far, high - corner).quadraticCurveTo(far, high, far - corner, high).lineTo(from, high).closePath();
  // Four panes, and the clay left between them.
  const across = (left + right) / 2, up = (low + top) / 2, half = bar / 2;
  for (const [a, b] of [[left, across - half], [across + half, right]]) for (const [c, d] of [[low, up - half], [up + half, top]])
    outline.holes.push(new THREE.Path().moveTo(a, c).lineTo(a, d).lineTo(b, d).lineTo(b, c).closePath() as THREE.Path);
  const wall = new THREE.ExtrudeGeometry(outline, { depth: thick - soft * 2, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 5 });
  return wall.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, thick - soft, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1));
}

function room({ mesh }: Scenery): Part {
  const { half, top, long, thick, across, deep, square, back } = ROOM, squares = across * deep;
  const group = new THREE.Group(), hinge = new THREE.Group(), chair = armchair();
  // Folded, it stands inside the wall with its upper side to the back.
  const slab = pad(half * 2, long, 0.05, thick, 0.014).rotateY(Math.PI).translate(0, long / 2, -thick / 2);
  const uniforms = {
    /** How far out from the wall the grid is scored. */
    scored: { value: 0 },
    /** How far the side wall is up. */
    stood: { value: 0 },
    /** How far the floor reaches from the wall. */
    reach: { value: long },
    /** How far each square is filled. */
    filled: { value: new Array<number>(squares).fill(0) },
    /** Where the chair is, how high, and how large, for its shadow. */
    chairAt: { value: new THREE.Vector4() },
  };
  const clay = (mesh.material as THREE.MeshPhysicalMaterial).clone(), wallClay = clay.clone(), wall = sideWall(), stand = new THREE.Group();
  // The folder's own lighter clay, so the corner shows.
  wallClay.color.set('#582b85');
  wallClay.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec3 vClayPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvClayPosition = position;');
    shader.fragmentShader = `varying vec3 vClayPosition;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN_GLSL}`)
      // Dark where it meets the floor and the back wall.
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        gl_FragColor.rgb *= 1.0 - 0.35 * exp(vClayPosition.z * 22.0) - 0.3 * exp(-max(vClayPosition.y - ${SIDE.from.toFixed(3)}, 0.0) * 22.0);`);
  };
  wallClay.customProgramCacheKey = () => 'room-wall';
  clay.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    // Its front edge is moved, corners and all, so it can come out of the wall like a drawer.
    shader.vertexShader = `uniform float reach;\nvarying vec3 vClayPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (position.y > ${(long / 2).toFixed(3)}) transformed.y -= ${long.toFixed(3)} - reach;
      vClayPosition = transformed;`);
    shader.fragmentShader = `uniform float scored;\nuniform float stood;\nuniform float filled[${squares}];\nuniform vec4 chairAt;\nvarying vec3 vClayPosition;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN_GLSL}`)
      // After the light and the tone mapping, so the lines are the page's own purple.
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        if (vClayPosition.z < ${(-thick / 2 + 0.006).toFixed(4)}) {
          vec2 on = vClayPosition.xy, size = vec2(${square.x.toFixed(3)}, ${square.z.toFixed(3)});
          vec2 grid = (on - vec2(${(-across * square.x / 2).toFixed(4)}, ${back.toFixed(4)})) / size;
          vec2 cell = clamp(floor(grid), vec2(0.0), vec2(${across - 1}.0, ${deep - 1}.0)), soft = max(fwidth(on), 0.0001);
          vec2 inCell = abs((grid - cell - 0.5) * size), room = size * 0.5 - inCell;
          // Tiled in two pale clays, or it would look like keys.
          float laid = step(abs(grid.x - ${across / 2}.0), ${across / 2}.0) * step(abs(grid.y - ${deep / 2}.0), ${deep / 2}.0) * smoothstep(0.0, 0.03, scored - on.y);
          vec3 pale = mix(vec3(0.63, 0.49, 0.80), vec3(0.79, 0.69, 0.89), mod(cell.x + cell.y, 2.0)) * (1.0 + clayGrain * 0.16);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, pale, 0.94 * laid);
          // A filled square comes up a little from its middle, just inside its lines, and fades: shrunk away it would leave a chip on the floor.
          float fill = filled[int(cell.y) * ${across} + int(cell.x)];
          vec2 short1 = size * 0.5 * mix(0.7, 1.0, fill) - 0.012 - inCell;
          vec2 full = clamp(short1 / soft + 0.5, 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.373, 0.145, 0.831), full.x * full.y * 0.9 * fill);
          // Each line is a cut in the clay, with its far lip in the shade.
          vec2 wide = max(vec2(0.0036), soft * 0.55);
          vec2 cut = 1.0 - smoothstep(wide - soft * 0.5, wide + soft * 0.5, abs(room));
          vec2 past = abs(on - vec2(0.0, ${(back + deep * square.z / 2).toFixed(4)})) - vec2(${across}.0, ${deep}.0) * size * 0.5;
          float inside = step(max(past.x - wide.x, past.y - wide.y), 0.0) * smoothstep(0.0, 0.03, scored - on.y);
          vec2 lip = 1.0 - smoothstep(wide, wide + 0.012, abs(room));
          gl_FragColor.rgb *= 1.0 - 0.18 * max(lip.x, lip.y) * inside;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.31, 0.13, 0.56), max(cut.x, cut.y) * inside);
          // Dark in the corner under each wall, and under the chair.
          gl_FragColor.rgb *= (1.0 - 0.5 * exp(-max(on.y - 0.06, 0.0) * 26.0)) * (1.0 - 0.4 * stood * exp(-max(${(half - SIDE.thick).toFixed(3)} - on.x, 0.0) * 20.0));
          float blur = 0.03 + chairAt.z * 0.35;
          vec2 off = max(abs(on - chairAt.xy - vec2(0.012, 0.006) * (1.0 + chairAt.z * 14.0)) - 0.1 * chairAt.w, 0.0);
          gl_FragColor.rgb *= 1.0 - vec3(0.5, 0.56, 0.36) * chairAt.w * (0.03 / blur) * exp(-dot(off, off) / (blur * blur));
        }`);
  };
  clay.customProgramCacheKey = () => 'room-floor';
  const floor = new THREE.Mesh(slab, clay);
  hinge.position.y = top - thick / 2;
  stand.add(new THREE.Mesh(wall, wallClay));
  // On the floor's upper side, along its right edge.
  stand.position.set(half - SIDE.thick, 0, -thick / 2);
  hinge.add(floor, stand);
  group.add(hinge, chair.mesh);

  /** It is a little loose on its square, and in its turn. */
  const x = new Knock(620, 38), z = new Knock(620, 38), turn = new Knock(760, 42), up = new Knock(520, 34), thud = new Knock(900, 26), bounce = new Knock(700, 24);
  /** Where the hand has it, or null, and from where on it that hand holds it. */
  let hand: THREE.Vector2 | null = null, over = false, landed = false, down = false, hopped = false, tilt = 0;
  /** How long it has been the visitor's own choice. The chair keeps still in the opening show, which moves on before it would be back. */
  let asked = 0;
  const grip = new THREE.Vector3(), at = new THREE.Vector3(), body = new THREE.Box3();
  const home = () => { x.cut(columnAt(seat.column)); z.cut(rowAt(seat.row)); turn.cut(seat.turn - 1); up.cut(); thud.cut(); bounce.cut(); hand = null; over = landed = down = hopped = false; asked = 0; };
  home();
  const box = () => body.set(vec(x.value - 0.2, top - 0.03, z.value - 0.18), vec(x.value + 0.2, top + 0.36, z.value + 0.18));
  /** Where the ray is over the floor, at the height it took hold of the chair. Above the back wall, or past the front, it stays on the nearest row. */
  const onFloor = ({ origin, direction }: THREE.Ray, height: number, dz: number) => {
    const near = rowAt(0), far = rowAt(deep - 1), steep = direction.y < -0.02;
    const deepAt = steep ? origin.z + direction.z * (height - origin.y) / direction.y + dz : -9;
    const held = THREE.MathUtils.clamp(deepAt, near, far);
    return new THREE.Vector2(origin.x + direction.x * (held - dz - origin.z) / Math.min(direction.z, -0.05), held);
  };
  const place = (px: number, pz: number) => {
    seat.column = THREE.MathUtils.clamp(Math.round((px - columnAt(0)) / square.x), 0, across - 1);
    seat.row = THREE.MathUtils.clamp(Math.round((pz - rowAt(0)) / square.z), 0, deep - 1);
  };
  const { smoothstep } = THREE.MathUtils;
  /** The back wall's four, then the front of the floor and the top of the side wall. */
  const { height: tall, depth: flat } = SHAPES.slab;
  const corners = [vec(-half, -tall / 2, -flat), vec(half, -tall / 2, -flat), vec(-half, tall / 2, -flat), vec(half, tall / 2, -flat), vec(-half, top - thick, 0), vec(half, top - thick, 0), vec(half, top, 0)];
  return {
    group,
    corners,
    reach: new THREE.Box3(vec(-half, top - thick, 0), vec(half, top + SIDE.high, long)),
    update({ delta, cut, chosen }, time, away, again) {
      if (away >= 1) { home(); uniforms.filled.value.fill(0); return; }
      const stay = 1 - smoothstep(away, 0.35, 1), now = cut ? 9 : time;
      if (away > 0) hand = null;

      // It falls open, and gives once where it lands.
      const fallen = Math.min(1, now / PLAN.fall);
      if (fallen >= 1 && !down) { down = true; if (!cut) bounce.hit(1.5); }
      if (cut) bounce.cut(); else bounce.step(delta);
      // Back from the folder its picture is up already, and a floor that fell open would cover it. Then it slides out of the wall, and the side wall grows from it.
      const slides = again && !cut && !(away > 0 && fallen >= 1), slid = again && !cut ? 1 - (1 - fallen) ** 3 : 1;
      const open = (slides ? 1 : Math.min(1, fallen * fallen * (1 - Math.abs(bounce.value)))) * stay;
      uniforms.reach.value = 0.12 + (long - 0.12) * slid;
      hinge.rotation.x = open * Math.PI / 2;
      corners[4].z = corners[5].z = corners[6].z = long * open * slid;
      // It turns on the wall's front edge, or a strip of the picture would show under it, and then slides home beneath the wall.
      hinge.position.z = 0.055 * smoothstep(open, 0, 0.12) * (1 - smoothstep(open, 0.6, 1));
      // Inside the clay it is narrower, or it would show past the round corners.
      const out = smoothstep(open, 0, 0.3);
      hinge.scale.set(0.97 + 0.03 * out, 0.9 + 0.1 * out, 1);
      // The side wall comes down flat on the floor, and stands up from it. Going, it lies down first.
      const up1 = THREE.MathUtils.clamp((now - PLAN.stand) / (PLAN.stood - PLAN.stand), 0, 1);
      const stood = up1 * up1 * (3 - 2 * up1) * (1 - smoothstep(away, 0, 0.45));
      stand.visible = open > 0.03 && (!slides || up1 > 0);
      stand.rotation.y = slides ? 0 : (1 - stood) * Math.PI / 2;
      stand.scale.z = slides ? Math.max(0.001, stood) : 1;
      stand.scale.x = Math.max(0.2, out);
      corners[6].y = top + SIDE.high * stood;
      uniforms.stood.value = THREE.MathUtils.clamp(stood, 0, 1);
      uniforms.scored.value = again && !cut ? uniforms.reach.value : now < PLAN.score ? 0 : (long + 0.04) * Math.min(1, (now - PLAN.score) / (PLAN.scored - PLAN.score));

      // The chair drops in, stops, and turns to its place.
      const drop = THREE.MathUtils.clamp((now - PLAN.chair) / (PLAN.land - PLAN.chair), 0, 1);
      if (drop >= 1 && !landed) { landed = true; if (!cut) thud.hit(2.2); }
      if (chosen) asked += delta;
      const hops = !known && !cut && !hand && away <= 0 && Math.min(now, asked) > PLAN.hop && asked < PLAN.back;
      if (hops !== hopped) { hopped = hops; if (!known && away <= 0) up.hit(2.2); }
      const column = seat.column + (hops ? (seat.column ? -1 : 1) : 0);
      const toX = hand ? hand.x : columnAt(column), toZ = hand ? hand.y : rowAt(seat.row), toTurn = now > PLAN.turn ? seat.turn : seat.turn - 1;
      const before = x.value;
      if (cut) { x.cut(toX); z.cut(toZ); turn.cut(toTurn); up.cut(); thud.cut(); }
      else {
        x.step(delta, toX); z.step(delta, toZ); turn.step(delta, toTurn); thud.step(delta);
        up.step(delta, hand ? 0.05 : over ? 0.014 : 0);
      }
      // It hangs back a little as it is pulled along.
      const pull = cut || !delta ? 0 : THREE.MathUtils.clamp((x.value - before) / delta * 0.07, -0.2, 0.2);
      tilt += (pull - tilt) * (1 - Math.exp(-delta * 16));
      const high = Math.max(0, up.value) + 0.35 * (1 - drop * drop);
      // Going, it sinks into its square: shrunk away, it would be a speck there.
      const gone = Math.min(1, away / 0.4) * 0.28, size = away >= 0.4 ? 0 : smoothstep(now, PLAN.chair, PLAN.chair + 0.07), squash = THREE.MathUtils.clamp(thud.value, -0.1, 0.14);
      chair.mesh.visible = size > 0;
      chair.sunk.value = away > 0 ? gone : -1;
      chair.mesh.position.set(x.value, top + high - gone * 1.16, z.value);
      chair.mesh.rotation.set(0, turn.value * Math.PI / 2, tilt, 'ZYX');
      chair.mesh.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5).multiplyScalar(size * 1.16);
      const quarter = THREE.MathUtils.euclideanModulo(turn.value, 4), first = Math.floor(quarter) % 4, part = quarter - Math.floor(quarter);
      chair.lit.value.set(0, 0, 0, 0).setComponent(first, 1 - part);
      chair.lit.value.setComponent((first + 1) % 4, part);
      uniforms.chairAt.value.set(x.value, z.value, high, size);
      const mine = seat.row * across + column, filled = uniforms.filled.value;
      for (let i = 0; i < squares; i++) {
        const to = i === mine && now > PLAN.turn && away <= 0 ? 1 : 0;
        filled[i] = cut ? to : filled[i] + (to - filled[i]) * (1 - Math.exp(-delta * 18));
      }
    },
    grab(ray) {
      // Not from behind, where the wall is in front of it.
      if (ray.direction.z > -0.2 || !ray.intersectBox(box(), at)) return false;
      // Still coming down: a finger there is meant for it, and not for the next word.
      if (!landed) return true;
      grip.set(0, THREE.MathUtils.clamp(at.y, top, top + 0.24), 0);
      const from = onFloor(ray, grip.y, 0);
      // Taken anywhere on it, it must not jump to the hand.
      grip.z = z.value - from.y;
      grip.x = x.value - onFloor(ray, grip.y, grip.z).x;
      hand = new THREE.Vector2(x.value, z.value);
      known = true;
      return true;
    },
    slide(ray) {
      if (!hand || ray.direction.z > -0.05) return;
      hand.copy(onFloor(ray, grip.y, grip.z));
      hand.x = THREE.MathUtils.clamp(hand.x + grip.x, columnAt(0) - 0.05, columnAt(across - 1) + 0.05);
      place(hand.x, hand.y);
    },
    drop(tap) {
      if (!hand) return;
      hand = null;
      thud.hit(1);
      if (tap) seat.turn += 1;
    },
    hover(ray) { over = Boolean(ray && landed && ray.direction.z < -0.2 && ray.intersectsBox(box())); },
    key(name) {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[name];
      if (!by && name !== 'Enter') return null;
      known = true;
      if (by) {
        seat.column = THREE.MathUtils.clamp(seat.column + by[0], 0, across - 1);
        seat.row = THREE.MathUtils.clamp(seat.row + by[1], 0, deep - 1);
      } else seat.turn += 1;
      up.hit(1.1);
      return by ? `chair, ${seat.column + 1} across, ${seat.row ? 'front' : 'back'}` : `chair, facing ${FACING[seat.turn % 4]}`;
    },
    dispose() { slab.dispose(); clay.dispose(); wall.dispose(); wallClay.dispose(); chair.mesh.geometry.dispose(); chair.mesh.material.dispose(); },
  };
}

/** What each kind puts on. A kind that is switched off, or has nothing, is as it always was. */
const MAKE: Partial<Record<Kind, (scenery: Scenery) => Part>> = {
  ...(UPGRADES.shopfront && { store: shopfront }),
  ...(UPGRADES.camera && { renders: camera }),
  ...(UPGRADES.room && { planner: room }),
};

export function createProps(scenery: Scenery) {
  const { model, renderer, scene, camera } = scenery;
  const made = new Map<Kind, Part & { ready: boolean }>();
  let on: Kind | null = null, away = 1, time = 0, gone = false;
  /** What was out was put away by the scroll, and not by another word; and so it is only back. */
  let scrolledOff = false, again = false;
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
  /** The parts that are out. */
  const out = () => (on && away < 0.5 ? made.get(on) : undefined);
  return {
    /** From 0, everything out, to 1, everything put away. The clay waits for 1 before it changes. */
    get away() { return away; },
    has: (kind: Kind | null) => Boolean(kind && MAKE[kind]),
    /** Whether keys do something with it. */
    movable: (kind: Kind | null) => Boolean(kind && made.get(kind)?.key),
    /** Makes a kind's parts ahead of time. */
    make,
    update(frame: PropsFrame) {
      const { kind, formed, morph, scrolled, near, delta, cut } = frame;
      if (kind) make(kind);
      const stay = Boolean(kind && made.get(kind)?.ready && scrolled <= 0.005 && (away < 1 ? kind === on : formed > 0.94 && morph < near));
      if (!stay && away <= 0) scrolledOff = scrolled > 0.005;
      if (stay && away >= 1) { again = scrolledOff && on === kind; on = kind; away = 0; time = 0; }
      else if (stay) { away = cut ? 0 : Math.max(0, away - delta / LEAVE); time += delta; }
      else away = cut ? 1 : Math.min(1, away + delta / LEAVE);
      made.forEach((part, of) => {
        const shown = of === on && away < 1;
        if (shown || part.group.visible) part.update(frame, time, shown ? away : 1, again);
        part.group.visible = shown;
      });
    },
    /** Whether a finger is on one of the parts. The ray is in the model's own axes. */
    hit: (ray: THREE.Ray) => { const part = out(); return Boolean(part && ray.intersectsBox(part.reach)); },
    /** The corners of what is out, if they have to be kept on the canvas. */
    get corners() { return on && away < 1 ? made.get(on)?.corners : undefined; },
    /** Grows the clay's box by what is out. */
    fit(box: THREE.Box3) { const part = out(); if (part) box.union(part.reach); },
    grab: (ray: THREE.Ray) => out()?.grab?.(ray) ?? false,
    slide(ray: THREE.Ray) { out()?.slide?.(ray); },
    drop(tap: boolean) { out()?.drop?.(tap); },
    hover(ray: THREE.Ray | null) { out()?.hover?.(ray); },
    key: (name: string) => out()?.key?.(name) ?? null,
    dispose() {
      gone = true;
      made.forEach(part => { part.dispose(); model.remove(part.group); });
      made.clear();
    },
  };
}
export type ClayProps = ReturnType<typeof createProps>;
