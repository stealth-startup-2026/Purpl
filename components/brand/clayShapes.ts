import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';
import { LEAD } from '@/lib/kinds';

/*
 * The other things the pebble can be: a browser window, a phone and a wide
 * slab. The model file is a sphere's grid of points (97 rows of 129) pushed
 * into the pebble, with a thin folder as its one other shape. Each shape here
 * gives every one of those same points a new place on a rounded slab, so the
 * clay moves between them without a seam and keeps its grain.
 */
const ROWS = 97, COLUMNS = 129;

type ShapeName = 'window' | 'phone' | 'slab';
interface Shape {
  width: number;
  height: number;
  /** Radius of the corners, seen from the front. */
  corner: number;
  /** Half the thickness. */
  depth: number;
  /** The picture on its face, measured from the middle of the slab. */
  picture: { width: number; height: number; y: number; corner: number };
  /** The three buttons of a browser window, pressed into its top edge. */
  buttons: boolean;
  /** Drawn this much larger, so the work on it can be read. A slab is thin where the pebble is round. */
  zoom: number;
}
const SHAPES: Record<ShapeName, Shape> = {
  window: { width: 1.9, height: 1.2, corner: 0.085, depth: 0.06, picture: { width: 1.8, height: 0.99, y: -0.055, corner: 0.035 }, buttons: true, zoom: 1.36 },
  phone: { width: 0.72, height: 1.5, corner: 0.125, depth: 0.06, picture: { width: 0.654, height: 1.431, y: 0, corner: 0.093 }, buttons: false, zoom: 1.26 },
  slab: { width: 1.9, height: 1.1, corner: 0.05, depth: 0.06, picture: { width: 1.82, height: 1.02, y: 0, corner: 0.02 }, buttons: false, zoom: 1.36 },
};
const NAMES = Object.keys(SHAPES) as ShapeName[];
const SHAPE_OF: Record<Kind, ShapeName | null> = {
  website: 'window', store: 'window', app: 'phone', planner: 'slab', renders: 'slab', other: null,
};
/** How rounded the front and back edges are. */
const BEVEL = 0.045;
/** Seen a little from the side, like the folder. */
const POSE = { yaw: 0.2, pitch: 0.07 };
/** Where the clay's shadow falls. */
const GROUND = -1.17;

/** A quarter of the outline, from the middle of the right side (0) to the middle of the top (1). A quarter of the points go to the corner, or it would look chipped. */
function quarter({ width, height, corner }: Shape, t: number) {
  const w = width / 2, h = height / 2;
  const middle = Math.atan2(h, w) / (Math.PI / 2);
  const from = Math.max(0.05, middle - 0.125), to = Math.min(0.95, middle + 0.125);
  if (t < from) return { x: w, y: (t / from) * (h - corner), nx: 1, ny: 0 };
  if (t > to) return { x: ((1 - t) / (1 - to)) * (w - corner), y: h, nx: 0, ny: 1 };
  const angle = ((t - from) / (to - from)) * (Math.PI / 2);
  const nx = Math.cos(angle), ny = Math.sin(angle);
  return { x: w - corner + nx * corner, y: h - corner + ny * corner, nx, ny };
}

/** The slab's points and normals, as differences from the pebble's own. */
function slabTarget(shape: Shape, positions: THREE.BufferAttribute, normals: THREE.BufferAttribute) {
  const movedBy = new Float32Array(positions.count * 3), turnedBy = new Float32Array(positions.count * 3);
  // The outer part of each half of the sphere becomes the rounded edge, the rest the flat face.
  const flat = 1.2;
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const i = row * COLUMNS + column;
      const down = (row / (ROWS - 1)) * Math.PI, around = (column / (COLUMNS - 1)) * Math.PI * 2;
      const x = -Math.sin(down) * Math.cos(around), y = Math.cos(down), z = Math.sin(down) * Math.sin(around);
      const edge = quarter(shape, Math.atan2(Math.abs(y), Math.abs(x)) / (Math.PI / 2));
      const sx = x < 0 ? -1 : 1, sy = y < 0 ? -1 : 1, sz = z < 0 ? -1 : 1;
      const out = Math.asin(Math.min(1, Math.hypot(x, y)));
      const along = Math.min(1, Math.sin(out) / Math.sin(flat));
      const bend = Math.max(0, (out - flat) / (Math.PI / 2 - flat)) * (Math.PI / 2);
      const inside = BEVEL * (1 - Math.sin(bend));
      const place = [
        sx * (edge.x - edge.nx * inside) * along,
        sy * (edge.y - edge.ny * inside) * along,
        sz * (shape.depth - BEVEL + BEVEL * Math.cos(bend)),
      ];
      // Right on the rim the two halves meet, and both must agree.
      const rim = bend > Math.PI / 2 - 1e-3;
      if (rim) place[2] = 0;
      const normal = [sx * edge.nx * Math.sin(bend), sy * edge.ny * Math.sin(bend), rim ? 0 : sz * Math.cos(bend)];
      movedBy.set([place[0] - positions.getX(i), place[1] - positions.getY(i), place[2] - positions.getZ(i)], i * 3);
      turnedBy.set([normal[0] - normals.getX(i), normal[1] - normals.getY(i), normal[2] - normals.getZ(i)], i * 3);
    }
  }
  return { position: new THREE.Float32BufferAttribute(movedBy, 3), normal: new THREE.Float32BufferAttribute(turnedBy, 3) };
}

/** Settles on its target without passing it. */
class Settle {
  value = 0;
  private speed = 0;
  constructor(private rate: number) {}
  step(target: number, delta: number) {
    const { rate } = this, gap = this.value - target;
    const keep = Math.exp(-rate * delta), push = (this.speed + rate * gap) * delta;
    this.speed = (this.speed - rate * push) * keep;
    this.value = target + (gap + push) * keep;
    return this.value;
  }
  cut(value: number) { this.value = value; this.speed = 0; }
}

/** A knock that dies away: it goes past, comes back and stops. */
class Knock {
  value = 0;
  private speed = 0;
  constructor(private pull = 340, private drag = 17) {}
  step(delta: number, target = 0) {
    // Small steps, or a slow frame would throw it further than it was hit.
    for (let left = delta; left > 0; left -= 1 / 240) {
      const dt = Math.min(left, 1 / 240);
      this.speed += (this.pull * (target - this.value) - this.drag * this.speed) * dt;
      this.value += this.speed * dt;
    }
    return this.value;
  }
  hit(speed: number) { this.speed += speed; }
  cut() { this.value = 0; this.speed = 0; }
}

export interface ClayFrame {
  delta: number;
  /** 0 is the pebble, 1 the folder. */
  morph: number;
  kind: Kind | null;
  /** How far the clay has floated up. */
  lift: number;
  light: THREE.Vector3;
  /** Reduced motion: no in-between. */
  cut: boolean;
  /** How far the folder is open, from 0 to 1. */
  open: number;
}

/** The dent under a finger: how wide, and how deep on the pebble and on a thin slab. */
const DENT = { wide: 0.3, pebble: 0.2, slab: 0.1 };
/** A quick press still sinks this long before the clay springs into something else, in seconds. */
const SINK = 0.12;
/** Shared by the clay and the picture on it, so they sink together. */
const DENT_GLSL = `
uniform vec3 dent;
float dentAt(vec2 at) { vec2 off = at - dent.xy; return dent.z * exp(-dot(off, off) / ${(DENT.wide * DENT.wide).toFixed(4)}); }
vec2 dentSlope(vec2 at) { return (at - dent.xy) * dentAt(at) * ${(-2 / (DENT.wide * DENT.wide)).toFixed(4)}; }
`;
/** The clay's own shader, with the dent in it. Only what faces the finger sinks. */
export function withDent(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, dent: { value: THREE.Vector3 }) {
  shader.uniforms.dent = dent;
  shader.vertexShader = DENT_GLSL + shader.vertexShader
    // The place is worked out before the normal, which needs it.
    .replace('#include <defaultnormal_vertex>', `#include <begin_vertex>
      #include <morphtarget_vertex>
      float facing = smoothstep(0.0, 0.5, objectNormal.z);
      objectNormal = normalize(objectNormal + vec3(dentSlope(transformed.xy), 0.0) * facing);
      transformed.z -= dentAt(transformed.xy) * facing;
      #include <defaultnormal_vertex>`)
    .replace(/(#include <normal_vertex>[\s\S]*?)#include <begin_vertex>/, '$1')
    .replace(/(#include <normal_vertex>[\s\S]*?)#include <morphtarget_vertex>/, '$1');
}

/** How much of a shape is left as the page is scrolled: gone, and a pebble again, before the folder begins. */
const leaving = (morph: number) => 1 - THREE.MathUtils.smoothstep(morph, 0.06, 0.42);

/** The shapes, the picture on the clay's face, its give under a finger and its shadow. */
export function createClay({ mesh, model, scene, renderer, dent, onFace }: {
  mesh: THREE.Mesh;
  model: THREE.Object3D;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** Where the clay is pushed in, in its own axes, and how deep. */
  dent: { value: THREE.Vector3 };
  onFace: (kind: Kind | null, pictured: boolean) => void;
}) {
  const { position, normal } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
  const targets = mesh.geometry.morphAttributes;
  // Another model file would not have these points in this order. Then the words work alone.
  if (position.count !== ROWS * COLUMNS || !targets.position || !targets.normal || !mesh.geometry.morphTargetsRelative) return null;
  const first = targets.position.length;
  for (const name of NAMES) {
    const target = slabTarget(SHAPES[name], position, normal);
    targets.position.push(target.position);
    targets.normal.push(target.normal);
  }
  mesh.updateMorphTargets();

  const weights = NAMES.map(() => new Settle(11));
  const boxes = NAMES.map(name => {
    const { width, height, depth } = SHAPES[name];
    return new THREE.Box3(new THREE.Vector3(-width / 2, -height / 2, -depth), new THREE.Vector3(width / 2, height / 2, depth));
  });

  const pebble = new THREE.Box3().setFromBufferAttribute(position), local = new THREE.Ray(), into = new THREE.Matrix4();

  const blank = new THREE.DataTexture(new Uint8Array([49, 12, 93, 255]), 1, 1);
  blank.needsUpdate = true;
  const faceUniforms = {
    picture: { value: blank as THREE.Texture },
    slabHalf: { value: new THREE.Vector2() },
    pictureHalf: { value: new THREE.Vector2() },
    pictureY: { value: 0 },
    corner: { value: 0 },
    buttons: { value: 0 },
    shown: { value: 0 },
    light: { value: new THREE.Vector3() },
    dent,
  };
  const faceMaterial = new THREE.ShaderMaterial({
    uniforms: faceUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `${DENT_GLSL}
      uniform vec2 slabHalf;
      varying vec2 vPlace;
      varying vec3 vNormalWorld;
      void main() {
        vPlace = position.xy * 2.0 * slabHalf;
        vNormalWorld = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace, -dentAt(vPlace), 1.0);
      }`,
    fragmentShader: `${DENT_GLSL}
      uniform sampler2D picture;
      uniform vec2 slabHalf;
      uniform vec2 pictureHalf;
      uniform float pictureY;
      uniform float corner;
      uniform float buttons;
      uniform float shown;
      uniform vec3 light;
      varying vec2 vPlace;
      varying vec3 vNormalWorld;
      float speck(vec2 cell) { return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 place = vPlace - vec2(0.0, pictureY);
        // The clay is pressed in from the middle, and the screen lies under it.
        vec2 open = pictureHalf * shown;
        float round = min(min(open.x, open.y), mix(0.22, corner, shown));
        vec2 past = abs(place) - open + round;
        float away = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - round;
        float soft = max(fwidth(away), 0.0001);
        float inPicture = 1.0 - smoothstep(-soft, 0.0, away);
        vec3 color = texture2D(picture, place / pictureHalf * 0.5 + 0.5).rgb;
        float alpha = inPicture;
        // While it is on its way, the rim of the clay shades the screen under it and is itself rounded over.
        float deep = smoothstep(0.0, 0.06, shown) * (1.0 - smoothstep(0.82, 1.0, shown));
        vec2 out2 = place / max(length(place), 0.001);
        float sunny = dot(out2, vec2(0.45, -0.89));
        color *= 1.0 - deep * (0.62 - 0.22 * sunny) * exp(min(away, 0.0) * 22.0);
        float rim = deep * (1.0 - inPicture) * exp(-max(away, 0.0) * 26.0);
        color = mix(color, sunny > 0.0 ? vec3(0.42, 0.2, 0.66) : vec3(0.07, 0.01, 0.15), 1.0 - inPicture);
        alpha = max(alpha, rim * (0.25 + 0.6 * abs(sunny)));
        if (buttons > 0.5) {
          vec2 dot0 = vPlace - vec2(-slabHalf.x + 0.1, slabHalf.y - 0.0775);
          dot0.x -= clamp(floor(dot0.x / 0.075 + 0.5), 0.0, 2.0) * 0.075;
          float size = 0.022 * smoothstep(0.8, 1.0, shown);
          float inDot = 1.0 - smoothstep(size - soft, size, length(dot0));
          color = mix(color, vec3(0.561, 0.376, 0.741), inDot);
          alpha = max(alpha, inDot);
        }
        // The same slow light runs over the picture.
        float grain = speck(floor(vPlace * 460.0)) - 0.5;
        float lit = 0.9 + 0.12 * max(dot(vNormalWorld, normalize(light)), 0.0);
        // A dent bends the picture but never shades it: on a page that looks like a smudge.
        // The grain stays on the clay: over a white page it looks like dirt.
        gl_FragColor = vec4(color * lit * (1.0 + grain * 0.015), alpha);
      }`,
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 24), faceMaterial);
  // The plane is sized in the shader, so its own bounds mean nothing.
  face.frustumCulled = false;
  face.raycast = () => {};
  model.add(face);

  const shadowUniforms = { strength: { value: 0 } };
  const shadowMaterial = new THREE.ShaderMaterial({
    uniforms: shadowUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float strength; varying vec2 vAt;
      void main() {
        float away = min(1.0, length(vAt));
        float fall = (1.0 - away * away); fall *= fall;
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(0.192, 0.047, 0.365, clamp(fall * strength + noise / 255.0, 0.0, 1.0));
      }`,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = GROUND;
  shadow.renderOrder = -1;
  scene.add(shadow);

  const pictures = new Map<Kind, THREE.Texture>();
  const asked = new Set<Kind>();
  const loader = new THREE.TextureLoader();
  let gone = false;
  const load = (kind: Kind) => {
    const job = LEAD[kind];
    if (!job || asked.has(kind)) return;
    asked.add(kind);
    loader.load(`/projects/faces/${job}.webp`, texture => {
      if (gone) { texture.dispose(); return; }
      texture.anisotropy = 4;
      // Sent to the graphics chip now, not in the middle of a move.
      renderer.initTexture(texture);
      pictures.set(kind, texture);
    }, undefined, () => asked.delete(kind));
  };

  /** What the clay is, or is on its way to. The old picture sinks in before it moves. */
  let current: Kind | null = null, told: Kind | null = null, toldPictured = false;
  let shown = 0, squeezeFor = 0, seen = 0, warm = false;
  const press = new Settle(11), squeeze = new Settle(13), knock = new Knock(), push = new Knock(520, 21);
  /** On its way to a new shape, and so still to land. */
  let flying = false;
  let pressed = false, pressedFor = Infinity;
  const pressAt = new THREE.Vector2();
  const pose = { pitch: 0, yaw: 0, back: 0, up: 0 };
  /** The words change on this, so they change with the clay. */
  const tell = (pictured: boolean) => {
    if (told === current && toldPictured === pictured) return;
    told = current; toldPictured = pictured;
    onFace(current, pictured);
  };

  return {
    load,
    pose,
    /** Where this ray meets the front of the clay, in its own axes. By its outline, since its 24,000 triangles would hold up the frame. */
    hit(ray: THREE.Ray) {
      const formed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      const size = pebble.clone();
      weights.forEach(({ value }, i) => { size.min.lerp(boxes[i].min, value); size.max.lerp(boxes[i].max, value); });
      local.copy(ray).applyMatrix4(into.copy(model.matrixWorld).invert());
      const front = size.max.z * THREE.MathUtils.lerp(0.6, 1, formed);
      const at = local.at((front - local.origin.z) / local.direction.z, new THREE.Vector3());
      const middle = size.getCenter(new THREE.Vector3()), half = size.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const x = Math.abs(at.x - middle.x) / half.x, y = Math.abs(at.y - middle.y) / half.y;
      return (formed > 0.5 ? Math.max(x, y) : Math.hypot(x, y)) <= 1.03 ? at : null;
    },
    /** From -1 to 1 over its box, and where on the clay itself, if it was hit. */
    press(x: number, y: number, on: THREE.Vector3 | null) {
      pressed = true; pressAt.set(x, y);
      if (!on) return;
      pressedFor = 0;
      dent.value.x = on.x; dent.value.y = on.y;
    },
    release() { pressed = false; },
    /**
     * How much of the folder there is at this point of the scroll. A shape has to
     * lose its picture and round off into the pebble first, or the two shapes
     * mix into a lump, so its folder starts later and catches up.
     */
    folder(morph: number) {
      const formed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      return morph * THREE.MathUtils.lerp(1, THREE.MathUtils.smoothstep(morph, 0.34, 0.74), formed);
    },
    /** Grows the pebble's box towards the shape's, for the part of the page that takes touches. */
    fit(box: THREE.Box3, morph: number) {
      weights.forEach(({ value }, i) => {
        box.min.lerp(boxes[i].min, value * leaving(morph));
        box.max.lerp(boxes[i].max, value * leaving(morph));
      });
    },
    update({ delta, morph, kind: wish, lift, light, cut, open }: ClayFrame) {
      if (wish) load(wish);
      // It is pushed in first, and only then springs into the next shape.
      pressedFor += delta;
      const sinking = !cut && pressedFor < SINK, kind = sinking ? current : wish;
      if (kind !== current && (cut || shown < 0.12)) {
        // Between two windows only the picture changes, but the clay still gives.
        current = kind;
        squeezeFor = 0.13;
        flying = true;
        if (cut) shown = 0;
      }
      const name = current && SHAPE_OF[current];
      weights.forEach((weight, i) => {
        const target = NAMES[i] === name ? 1 : 0;
        if (cut) weight.cut(target); else weight.step(target, delta);
        mesh.morphTargetInfluences![first + i] = weight.value * leaving(morph);
      });
      const formed = name ? weights[NAMES.indexOf(name)].value : 0;
      // It lands as it takes its shape: past its size by a few percent, and back.
      if (flying && (name ? formed : 1 - Math.min(1, weights.reduce((sum, { value }) => sum + value, 0))) > 0.86) {
        flying = false;
        if (!cut) knock.hit(1);
      }
      const picture = current && pictures.get(current);
      // Scrolling lets the picture sink back before the slab turns into the folder.
      const folding = THREE.MathUtils.smoothstep(morph, 0.005, 0.1);
      const up = Boolean(name && picture && kind === current && formed > 0.94);
      if (cut) shown = up ? 1 : 0;
      else shown = THREE.MathUtils.clamp(shown + (up ? delta / 0.6 : -delta / 0.2), 0, 1);
      const visible = Math.min(shown, 1 - folding);
      if (name && picture) {
        const shape = SHAPES[name];
        faceUniforms.picture.value = picture;
        faceUniforms.slabHalf.value.set(shape.width / 2, shape.height / 2);
        faceUniforms.pictureHalf.value.set(shape.picture.width / 2, shape.picture.height / 2);
        faceUniforms.pictureY.value = shape.picture.y;
        faceUniforms.corner.value = shape.picture.corner;
        faceUniforms.buttons.value = shape.buttons ? 1 : 0;
        // The last of the pebble's bulge is still sinking as the picture comes up.
        face.position.z = shape.depth + 0.003 + (1 - formed) * 0.62;
      }
      faceUniforms.shown.value = THREE.MathUtils.smoothstep(visible, 0, 1);
      faceUniforms.light.value.copy(light);
      // Drawn once with nothing showing, so the chip has it ready.
      face.visible = visible > 0 || !warm;
      warm = true;
      tell(Boolean(name && picture) && folding < 0.5);

      squeezeFor = Math.max(0, squeezeFor - delta);
      const give = cut ? 0 : press.step(pressed ? 1 : 0, delta);
      const slabbed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      if (cut) push.cut(); else push.step(delta, sinking || (pressed && pressedFor < Infinity) ? 1 : 0);
      if (!pressed && pressedFor > 2) pressedFor = Infinity;
      dent.value.z = push.value * THREE.MathUtils.lerp(DENT.pebble, DENT.slab, slabbed) * leaving(morph);
      const squash = cut ? 0 : squeeze.step(squeezeFor > 0 ? 1.6 : 0, delta) * (1 - morph);
      if (cut) knock.cut(); else knock.step(delta);
      const over = knock.value * leaving(morph);
      const spread = 1 / Math.sqrt(1 - 0.12 * give), widen = 1 / Math.sqrt(1 - 0.12 * squash);
      const total = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0)) * leaving(morph);
      const zoom = 1 + weights.reduce((sum, { value }, i) => sum + (SHAPES[NAMES[i]].zoom - 1) * value, 0) * leaving(morph);
      model.scale.set(spread * widen, spread * (1 - 0.12 * squash), (1 - 0.12 * give) * widen).multiplyScalar(zoom * (1 + over));
      pose.yaw = POSE.yaw * total + pressAt.x * 0.07 * give;
      pose.pitch = POSE.pitch * total - pressAt.y * 0.07 * give;

      // Pushed away as it spreads, or it would seem to grow.
      pose.back = -0.22 * give;
      // Down as it gathers itself, up as it lands.
      pose.up = (over * 0.9 - squash * 0.035) * leaving(morph);

      // One soft shadow. It tightens and darkens as the clay floats down.
      seen = cut ? 1 : Math.min(1, seen + delta / 0.6);
      const folded = THREE.MathUtils.smoothstep(morph, 0.3, 1);
      let width = 1.5, depth = 0.95, height = 0;
      weights.forEach(({ value }, i) => {
        const shape = SHAPES[NAMES[i]];
        width += (shape.width * shape.zoom * 1.0 - 1.5) * value;
        depth += (0.6 - 0.95) * value;
        height += (1 - (shape.height * shape.zoom) / 2) * value;
      });
      // Under the folder too, until it opens and flies up the page.
      width = THREE.MathUtils.lerp(width, 1.9, folded);
      depth = THREE.MathUtils.lerp(depth, 0.6, folded);
      height = THREE.MathUtils.lerp(height, 0.5, folded);
      const high = lift + pose.up;
      const loose = 1 + high * 2.4 + height * 0.25;
      shadow.scale.set(width * loose, depth * loose, 1);
      shadow.position.y = GROUND + height * 0.55;
      shadowUniforms.strength.value = 0.3 * Math.max(0, 1 - high * 5) * (1 - height * 0.35) * seen * (1 - Math.min(1, open * 4));
      shadow.visible = shadowUniforms.strength.value > 0.002;
    },
    dispose() {
      gone = true;
      pictures.forEach(texture => texture.dispose());
      blank.dispose();
      face.geometry.dispose();
      faceMaterial.dispose();
      shadow.geometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
export type Clay = NonNullable<ReturnType<typeof createClay>>;
