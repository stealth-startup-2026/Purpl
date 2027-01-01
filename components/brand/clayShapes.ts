import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';
import { faceOf, LEAD } from '@/lib/kinds';
import { UPGRADES } from '@/lib/upgrades';
import { createCarry, HOME } from './clayCarry';
import { createHands, handUniforms, withHands, type HandUniforms } from './clayHands';
import type { ClayProps } from './clayProps';

/*
 * The other things the pebble can be: a browser window, a phone and a wide
 * slab. The model file is a sphere's grid of points (97 rows of 129) pushed
 * into the pebble, with a thin folder as its one other shape. Each shape here
 * gives every one of those same points a new place on a rounded slab, so the
 * clay moves between them without a seam and keeps its grain.
 */
const ROWS = 97, COLUMNS = 129;

type ShapeName = 'window' | 'phone' | 'slab' | 'camera';
interface Shape {
  width: number;
  height: number;
  /** Radius of the corners, seen from the front. */
  corner: number;
  /** Half the thickness. */
  depth: number;
  /** The picture on its face, measured from the middle of the slab. */
  picture: { width: number; height: number; /** To the right of the middle. */ x?: number; y: number; corner: number };
  /** The three buttons of a browser window, pressed into its top edge. */
  buttons: boolean;
  /** Drawn this much larger, so the work on it can be read. A slab is thin where the pebble is round. */
  zoom: number;
  /** Its picture is behind six blades, which turn open. */
  blades?: boolean;
}
export const SHAPES: Record<ShapeName, Shape> = {
  window: { width: 1.9, height: 1.2, corner: 0.085, depth: 0.06, picture: { width: 1.8, height: 0.99, y: -0.055, corner: 0.035 }, buttons: true, zoom: 1.36 },
  phone: { width: 0.72, height: 1.5, corner: 0.125, depth: 0.06, picture: { width: 0.654, height: 1.431, y: 0, corner: 0.093 }, buttons: false, zoom: 1.26 },
  slab: { width: 1.9, height: 1.1, corner: 0.05, depth: 0.06, picture: { width: 1.82, height: 1.02, y: 0, corner: 0.02 }, buttons: false, zoom: 1.36 },
  // A border all round, and more of it on the right, where the hand goes.
  camera: { width: 1.9, height: 1.1, corner: 0.1, depth: 0.11, picture: { width: 1.54, height: 0.863, x: -0.08, y: 0, corner: 0.055 }, buttons: false, zoom: 1.36, blades: true },
};
const SHAPE_OF: Record<Kind, ShapeName | null> = {
  website: 'window', store: 'window', app: 'phone', planner: 'slab', renders: UPGRADES.camera ? 'camera' : 'slab', other: null,
};
/** Only the shapes that some kind takes: each is one more set of points on the graphics chip. */
const NAMES = (Object.keys(SHAPES) as ShapeName[]).filter(name => Object.values(SHAPE_OF).includes(name));
/** How rounded the front and back edges are. */
const BEVEL = 0.045;
/** Seen a little from the side, like the folder. */
const POSE = { yaw: 0.2, pitch: 0.07 };
/** How each kind is held: how large, turned and tipped, how far up and to the side, and how much lower its shadow falls. */
interface Look { zoom: number; yaw: number; pitch: number; up: number; side: number; under: number }
const lookOf = (kind: Kind): Look => {
  const shape = SHAPE_OF[kind];
  return shape ? { zoom: SHAPES[shape].zoom, ...POSE, up: 0, side: 0, under: 0 } : { zoom: 1, yaw: 0, pitch: 0, up: 0, side: 0, under: 0 };
};
/** A kind whose own upgrade is on can be held in its own way. The others keep the values of their shape. */
const LOOK: Record<Kind, Look> = {
  website: lookOf('website'),
  // An awning stands out from it, and has to stay on the canvas.
  store: UPGRADES.shopfront ? { zoom: 1.28, yaw: 0.2, pitch: 0.07, up: -0.06, side: 0, under: 0 } : lookOf('store'),
  app: lookOf('app'),
  // From a little above, so the floor that folds out of it is seen. Smaller and to the left, for its side wall.
  planner: UPGRADES.room ? { zoom: 1.12, yaw: 0.32, pitch: 0.3, up: 0.13, side: -0.09, under: 0.07 } : lookOf('planner'),
  // Lower, for the finder on top.
  renders: UPGRADES.camera ? { zoom: 1.32, yaw: 0.2, pitch: 0.07, up: -0.12, side: 0, under: 0 } : lookOf('renders'),
  other: lookOf('other'),
};
/** The planner as a real room: seen from its open corner once it has unfolded, and held like any slab until then. */
const ROOM3D = UPGRADES.room && UPGRADES.room3d;
const ROOM_LOOK: Look = { zoom: 1.14, yaw: 0.62, pitch: 0.42, up: 0.07, side: 0, under: 0.07 };
/** On a phone on its side: lower, out of the page's faded top. */
const ROOM_BESIDE: Look = { ...ROOM_LOOK, zoom: 0.92, side: -0.1, up: -0.1 };
/** Shut, and there: as small as the other slabs are beside the words. */
const COVER_BESIDE: Partial<Look> = { zoom: 1.18, side: 0.012 };
/** How far such a room may be tipped by hand, in all, and how high and low it may come on the canvas: the words are there. */
const TILT = { min: -0.45, max: 1 }, SPAN = { high: 1, low: 1.13 }, SPAN_BESIDE = { high: 0.72, low: 1.22 };
/** On a phone on its side the words begin right beside the clay, so what is wide is smaller there. The same query is in Blank.module.css. */
const SIDEWAYS = '(max-height: 500px) and (min-width: 640px)';
const BESIDE: Partial<Record<Kind, Partial<Look>>> = {
  ...(UPGRADES.hands && { website: { zoom: 1.2, side: 0.012 } }),
  ...(UPGRADES.shopfront && { store: { zoom: 1.12, side: 0.01 } }),
  ...(UPGRADES.camera && { renders: { zoom: 1.18, side: 0.012 } }),
  ...(UPGRADES.room && { planner: { zoom: 1, side: -0.13, up: 0.1 } }),
};
/** The wide ones, which would be cut off at the edge of the canvas when they are tipped or turned. */
const KEPT: Partial<Record<Kind, boolean>> = { website: UPGRADES.hands, store: UPGRADES.shopfront, renders: UPGRADES.camera };
/** How much of the canvas may be used by what stands out of the clay, from the middle to an edge. */
const ROOMY = 0.97;
/** Whether any kind has small parts to put on. Their code is not fetched otherwise. */
const DRESSED = UPGRADES.shopfront || UPGRADES.camera || UPGRADES.room;

/** The four jerseys on the store's page, where they are on the clay: read off the picture, 1024 by 563. */
const onPage = (x: number, y: number) => {
  const { width, height, y: middle } = SHAPES.window.picture;
  return { x: (x / 1024 - 0.5) * width, y: (0.5 - y / 563) * height + middle };
};
export const TILES = {
  x: [338, 525, 711.5, 898.5].map(x => onPage(x, 0).x),
  y: onPage(0, 329.5).y,
  width: (175 / 1024) * SHAPES.window.picture.width,
  height: (219 / 563) * SHAPES.window.picture.height,
};
/** The page under a jersey that has come forward: plain, with the jersey's soft shadow. */
const TRAYS_GLSL = `
        for (int i = 0; i < 4; i++) {
          float out1 = clamp(trays[i], 0.0, 1.3);
          if (out1 <= 0.0) continue;
          vec2 from = vPlace - vec2(${TILES.x[0].toFixed(4)} + float(i) * ${((TILES.x[3] - TILES.x[0]) / 3).toFixed(4)}, ${TILES.y.toFixed(4)});
          vec2 tile = vec2(${(TILES.width / 2).toFixed(4)}, ${(TILES.height / 2).toFixed(4)});
          vec2 off = abs(from) - tile - 0.004;
          color = mix(color, vec3(0.996), step(max(off.x, off.y), 0.0));
          off = abs(from - vec2(0.022, -0.034) * out1) - tile + 0.03;
          float past1 = length(max(off, 0.0)) + min(max(off.x, off.y), 0.0) - 0.03;
          color *= 1.0 - vec3(0.36, 0.42, 0.3) * min(out1, 1.0) * (1.0 - smoothstep(-0.03, 0.045, past1));
        }`;
/**
 * The camera's blades, by how far its picture has come, from 0 to 1. They are
 * there, shut, from `there`; the button goes down at `press`, and they open.
 */
export const SHUTTER = { from: 0.12, there: 0.22, press: 0.33, seconds: 0.75 };
/** How wide the shut blades are, from the middle to a side, and how wide open clears the picture's corners. */
const IRIS = { shut: 0.36, clear: 0.93, turn: THREE.MathUtils.degToRad(50) };
/** How far the blades are open. */
const parted = (shown: number) => {
  const left = 1 - THREE.MathUtils.clamp((shown - SHUTTER.press) / (1 - SHUTTER.press), 0, 1);
  return 1 - left * left;
};
/** Six blades round a six-sided hole, each lying over the one before it. `iris` is the size of their well, the size of the hole, their turn, and how deep they lie. */
const BLADES_GLSL = `
        if (iris.w > 0.0) {
          vec3 tone = vec3(0.0);
          float hole = -9.0, wall = -9.0, edge = 9.0, under = 9.0, last = dot(place, vec2(cos(iris.z - 1.0472), sin(iris.z - 1.0472))) - iris.y;
          for (int i = 0; i < 6; i++) {
            float turn = float(i) * 1.0472;
            float here = dot(place, vec2(cos(iris.z + turn), sin(iris.z + turn))) - iris.y;
            wall = max(wall, dot(place, vec2(cos(turn), sin(turn))) - iris.x);
            hole = max(hole, here);
            // Past the last side but not this one: that is the blade before.
            if (last > 0.0 && here <= 0.0) {
              int of = i - (i / 3) * 3;
              tone = of == 0 ? vec3(0.231, 0.082, 0.569) : of == 1 ? vec3(0.31, 0.122, 0.753) : vec3(0.373, 0.145, 0.831);
              edge = min(last, -here);
              under = -here;
            }
            last = here;
          }
          float dot1 = max(fwidth(place.x), fwidth(place.y)), line = max(0.0045, dot1 * 0.75);
          // What lies under a blade is a little darker beside it.
          tone *= 1.0 - 0.3 * exp(-under * 34.0);
          color *= 1.0 - 0.55 * iris.w * exp(min(hole, 0.0) * 18.0);
          color = hole > 0.0 ? tone : color;
          color = mix(vec3(0.075, 0.02, 0.2), color, smoothstep(line, line + dot1, min(abs(hole), hole > 0.0 ? edge : 9.0)));
          away = max(away, wall);
          // The well's soft rim stays on the clay, and off the page round it.
          vec2 body = abs(vPlace) - slabHalf + 0.1;
          deep = iris.w * (1.0 - smoothstep(-0.04, -0.005, length(max(body, 0.0)) + min(max(body.x, body.y), 0.0) - 0.1));
        }`;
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

const NOWHERE = new THREE.Vector3();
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
export class Knock {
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
  cut(value = 0) { this.value = value; this.speed = 0; }
}

export interface ClayFrame {
  delta: number;
  /** 0 is the pebble, 1 the folder. */
  morph: number;
  /** Where the page is scrolled to, which `morph` follows. */
  scrolled: number;
  kind: Kind | null;
  /** What the visitor chose. Only that goes into the folder, and not what the opening show stopped on. */
  carried: Kind | null;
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
export function withDent(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, dent: { value: THREE.Vector3 }, hands?: HandUniforms) {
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
  if (hands) withHands(shader, hands);
}
/** What the hands tell the shader. Nothing while their switch is off, and the shader is as it was. */
export const handsOn = () => UPGRADES.hands ? handUniforms() : undefined;

/** How much of a shape is left as the page is scrolled: gone, and a pebble again, before the folder begins. */
const leaving = (morph: number) => 1 - THREE.MathUtils.smoothstep(morph, 0.06, 0.42);

/** The shapes, the picture on the clay's face, its give under a finger and its shadow. */
export function createClay({ mesh, model, scene, camera, renderer, dent, hands: worked, onFace }: {
  mesh: THREE.Mesh;
  model: THREE.Object3D;
  scene: THREE.Scene;
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
  /** Where the clay is pushed in, in its own axes, and how deep. */
  dent: { value: THREE.Vector3 };
  hands?: HandUniforms;
  onFace: (kind: Kind | null, pictured: boolean, movable: boolean) => void;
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
    pictureAt: { value: new THREE.Vector2() },
    corner: { value: 0 },
    buttons: { value: 0 },
    shown: { value: 0 },
    taken: { value: 0 },
    light: { value: new THREE.Vector3() },
    trays: { value: new THREE.Vector4(0, 0, 0, 0) },
    iris: { value: new THREE.Vector4(0, 0, 0, 0) },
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
      uniform vec2 pictureAt;
      uniform float corner;
      uniform float buttons;
      uniform float shown;
      uniform float taken;
      uniform vec3 light;${UPGRADES.shopfront ? '\n      uniform vec4 trays;' : ''}${UPGRADES.camera ? '\n      uniform vec4 iris;' : ''}
      varying vec2 vPlace;
      varying vec3 vNormalWorld;
      float speck(vec2 cell) { return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 place = vPlace - pictureAt;
        // The clay is pressed in from the middle, and the screen lies under it.
        vec2 open = pictureHalf * shown;
        float round = min(min(open.x, open.y), mix(0.22, corner, shown));
        vec2 past = abs(place) - open + round;
        float away = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - round;
        vec3 color = texture2D(picture, place / pictureHalf * 0.5 + 0.5).rgb;${UPGRADES.shopfront ? TRAYS_GLSL : ''}
        // While it is on its way, the rim of the clay shades the screen under it and is itself rounded over.
        float deep = smoothstep(0.0, 0.06, shown) * (1.0 - smoothstep(0.82, 1.0, shown));${UPGRADES.camera ? BLADES_GLSL : ''}
        float soft = max(fwidth(away), 0.0001);
        float inPicture = 1.0 - smoothstep(-soft, 0.0, away);
        float alpha = inPicture;
        vec2 out2 = place / max(length(place), 0.001);
        float sunny = dot(out2, vec2(0.45, -0.89));
        color *= 1.0 - deep * (0.62 - 0.22 * sunny) * exp(min(away, 0.0) * 22.0);
        float rim = deep * (1.0 - inPicture) * exp(-max(away, 0.0) * 26.0);
        color = mix(color, sunny > 0.0 ? vec3(0.42, 0.2, 0.66) : vec3(0.07, 0.01, 0.15), 1.0 - inPicture);
        alpha = max(alpha, rim * (0.25 + 0.6 * abs(sunny)));
        // The picture has come off as a sheet, and only the clay is left.
        alpha *= 1.0 - min(taken, 1.0);
        if (buttons > 0.0) {
          vec2 dot0 = vPlace - vec2(-slabHalf.x + 0.1, slabHalf.y - 0.0775);
          dot0.x -= clamp(floor(dot0.x / 0.075 + 0.5), 0.0, 2.0) * 0.075;
          float size = 0.022 * smoothstep(0.8, 1.0, shown) * buttons;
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
    loader.load(faceOf(job), texture => {
      if (gone) { texture.dispose(); return; }
      texture.anisotropy = 4;
      // Sent to the graphics chip now, not in the middle of a move.
      renderer.initTexture(texture);
      pictures.set(kind, texture);
    }, undefined, () => asked.delete(kind));
  };

  /** The small parts the clay puts on. If they never come, the shapes stay as they are without them. */
  let props: ClayProps | null = null, asleep = DRESSED;
  const wake = () => {
    if (!asleep) return;
    asleep = false;
    import('./clayProps').then(({ createProps }) => {
      if (!gone) props = createProps({ model, mesh, scene, camera, renderer, faceTexture: kind => pictures.get(kind), trays: faceUniforms.trays, dent, light: faceUniforms.light });
      if (listed) props?.ready();
    }).catch(() => {});
  };
  /** The list has been opened. */
  let listed = false;
  const waking = DRESSED ? window.setTimeout(wake, 100) : 0;
  /** Coming down into the folder, the sheet gives it a push. */
  const landing = new Knock(300, 20);
  const carry = UPGRADES.carry ? createCarry({
    model, mesh, pictures,
    lies: kind => { const name = SHAPE_OF[kind]; return name && { ...SHAPES[name].picture, z: SHAPES[name].depth + 0.003 }; },
    light: faceUniforms.light, land: () => landing.hit(-1.7),
  }) : null;
  /** How this kind is held beyond what its shape already does. */
  const held = { zoom: new Settle(11), yaw: new Settle(11), pitch: new Settle(11), up: new Settle(11), side: new Settle(11), under: new Settle(11) };

  /** What the clay is, or is on its way to. The old picture sinks in before it moves. */
  let current: Kind | null = null, told: Kind | null = null, toldPictured = false, toldMovable = false;
  let shown = 0, squeezeFor = 0, seen = 0, warm = false;
  const press = new Settle(11), squeeze = new Settle(13), knock = new Knock(), push = new Knock(520, 21);
  /** The body's own kick as the camera goes off. */
  const kick = new Knock();
  const hands = worked ? createHands({ position, uniforms: worked, first, tap: () => kick.hit(0.9) }) : null;
  /** Half the clay's width and height, as a pebble or as one of the shapes. */
  const halfOf = (kind: Kind | null) => {
    const shape = kind && SHAPE_OF[kind];
    return shape ? new THREE.Vector2(SHAPES[shape].width / 2, SHAPES[shape].height / 2) : new THREE.Vector2(1, 1);
  };
  /** The room is folding for another word, or was and is wanted again: its cover is plain until it is right open or right shut. */
  let plain = false;
  /** The store after the planner: one flat slab becomes another, so its page need not wait for the last of it. */
  let alike = false;
  /** And the camera after the planner: the same flat slab, so nothing would be seen of it taking its shape. It does that quicker. */
  let hasty = 1;
  /** How far the slab's own front gives under a finger. Not at all while it is the back of a room, where it would come through the wall in front of it. */
  let gives = 1;
  /** On its way to a new shape, and so still to land. */
  let flying = false;
  let pressed = false, pressedFor = Infinity;
  const pressAt = new THREE.Vector2();
  const pose = { pitch: 0, yaw: 0, back: 0, up: 0, side: 0 }, pivot = new THREE.Vector3();
  const sideways = window.matchMedia(SIDEWAYS), corner = new THREE.Vector3();
  /** How much of a shape is left, as of the last frame. */
  let left = 1;
  /** The words change on this, so they change with the clay. */
  const tell = (pictured: boolean, kind = current) => {
    const movable = kind === current && (props?.movable(kind) ?? false);
    if (told === kind && toldPictured === pictured && toldMovable === movable) return;
    told = kind; toldPictured = pictured; toldMovable = movable;
    onFace(kind, pictured, movable);
  };

  const folderAt = (morph: number) => {
    const formed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
    return morph * THREE.MathUtils.lerp(1, THREE.MathUtils.smoothstep(morph, 0.34, 0.74), formed);
  };

  /** A ray in the clay's own axes. */
  const inside = (ray: THREE.Ray) => local.copy(ray).applyMatrix4(into.copy(model.matrixWorld).invert());

  return {
    load,
    /** The sheet from the clay is out, in the place of the folder's front paper, and how far the cover leans open for it. */
    get carrying() { return Boolean(carry?.held); },
    get ajar() { return carry?.ajar ?? 0; },
    wake() { listed = true; wake(); props?.ready(); },
    pose,
    /** What the clay turns about, in its own axes. */
    pivot,
    /** How far it may be tipped by hand beyond how it is held, or null if as far as anyone likes. */
    get tilt() { const posed = props?.stage?.posed ?? 0; return posed > 0.5 ? { min: TILT.min - pose.pitch, max: TILT.max - pose.pitch } : null; },
    /** Where this ray meets the front of the clay, in its own axes. By its outline, since its 24,000 triangles would hold up the frame. */
    hit(ray: THREE.Ray) {
      const formed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      const size = pebble.clone();
      weights.forEach(({ value }, i) => { size.min.lerp(boxes[i].min, value); size.max.lerp(boxes[i].max, value); });
      inside(ray);
      const front = size.max.z * THREE.MathUtils.lerp(0.6, 1, formed);
      const at = local.at((front - local.origin.z) / local.direction.z, new THREE.Vector3());
      const middle = size.getCenter(new THREE.Vector3()), half = size.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const x = Math.abs(at.x - middle.x) / half.x, y = Math.abs(at.y - middle.y) / half.y;
      if ((formed > 0.5 ? Math.max(x, y) : Math.hypot(x, y)) <= 1.03) return at;
      // What stands out from the clay is pressed where it is fixed.
      return props?.hit(local) ? at.set(THREE.MathUtils.clamp(at.x, -half.x, half.x), THREE.MathUtils.clamp(at.y, -half.y * 0.9, half.y * 0.9), at.z) : null;
    },
    /** Takes hold of a small part that can be moved, if the ray is on one. Then the clay is neither pressed nor turned. */
    grab: (ray: THREE.Ray) => props?.grab(inside(ray)) ?? false,
    slide(ray: THREE.Ray) { props?.slide(inside(ray)); },
    drop(tap: boolean) { props?.drop(tap); },
    hover(ray: THREE.Ray | null) { props?.hover(ray && inside(ray)); },
    key: (name: string) => props?.key(name) ?? null,
    /** A tap on the part that is out. True if it was meant for that, and not for the next word. */
    tap: (ray: THREE.Ray) => props?.tap(inside(ray)) ?? false,
    /** Turned side on, a room is deeper than the canvas is wide. How much smaller it is drawn then, once it has its place and its turn. */
    shrink(view: THREE.PerspectiveCamera) {
      let size = 1;
      const high = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * ROOMY, wide = high * view.aspect;
      const { x, y, z } = model.position, far = view.position.z - z;
      const points = [...props?.corners ?? []];
      if (current && KEPT[current]) {
        // Only as far as the clay is that shape already, so nothing jumps when it begins or ends.
        const { min, max } = boxes[NAMES.indexOf(SHAPE_OF[current]!)], formed = weights[NAMES.indexOf(SHAPE_OF[current]!)].value * left;
        for (let i = 0; i < 8; i++) points.push(new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).multiplyScalar(formed));
      }
      const posed = props?.stage?.posed ?? 0, span = sideways.matches ? SPAN_BESIDE : SPAN;
      for (const point of points) {
        corner.copy(point).sub(pivot).multiply(model.scale).applyEuler(model.rotation);
        // Each edge of the canvas is a slanted plane, and the corner may come up to it along its line from the middle.
        for (const [out, at, edge] of [[corner.x, x, wide], [-corner.x, -x, wide], [corner.y, y, high], [-corner.y, -y, high]]) {
          const past = out + edge * corner.z;
          if (past > 0) size = Math.min(size, (edge * far - at) / past);
        }
        // A room keeps clear of the words above and below it, too. These two edges come in with its pose.
        if (posed > 0) for (const [out, at, limit] of [[corner.y, y, span.high], [-corner.y, -y, span.low]]) {
          const edge = limit / view.position.z, past = out + edge * corner.z;
          if (past > 0) size = Math.min(size, THREE.MathUtils.lerp(1, Math.min(1, (edge * far - at) / past), posed));
        }
      }
      return size;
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
    folder: folderAt,
    /** The parts are put away before the clay starts to fold, so a quick scroll waits for them: a fifth of a second at most. */
    hold(morph: number, before: number) {
      const next = carry?.hold(morph, before) ?? morph;
      return !props || props.away >= 1 ? next : Math.min(next, Math.max(before, props.away < 0.5 ? 0.006 : 0.05));
    },
    /** The sheet is in the place of the words above the clay, so they have to wait. */
    covers: (view: THREE.Camera) => carry?.over(view) ?? false,
    /** Grows the pebble's box towards the shape's, for the part of the page that takes touches. */
    fit(box: THREE.Box3, morph: number) {
      weights.forEach(({ value }, i) => {
        box.min.lerp(boxes[i].min, value * leaving(morph));
        box.max.lerp(boxes[i].max, value * leaving(morph));
      });
      props?.fit(box);
      carry?.fit(box);
    },
    update({ delta, morph, scrolled, kind: wish, carried, lift, light, cut, open }: ClayFrame) {
      if (wish) { load(wish); wake(); }
      left = leaving(morph);
      // It is pushed in first, and only then springs into the next shape.
      pressedFor += delta;
      const sinking = !cut && pressedFor < SINK, kind = sinking || carry?.homing(wish, morph) ? current : wish;
      // A move of the hands is finished first, quickly. The words do not wait for it.
      const hurry = Boolean(hands?.busy && kind !== current);
      if (kind !== current && (cut || (!hurry && shown < 0.12 && (props?.away ?? 1) >= 1))) {
        // The blades are gone by now, and the next picture must not begin where they were.
        if (current && SHAPES[SHAPE_OF[current] ?? 'slab'].blades) shown = 0;
        hands?.begin(cut ? null : kind, weights.map(({ value }) => value), { was: halfOf(current), now: halfOf(kind) });
        alike = ROOM3D && !cut && current === 'planner' && kind === 'store';
        hasty = ROOM3D && !cut && UPGRADES.camera && current === 'planner' && kind === 'renders' ? 2 : 1;
        // Between two windows only the picture changes, but the clay still gives.
        current = kind;
        squeezeFor = 0.13;
        flying = true;
        if (cut) shown = 0;
      }
      const name = current && SHAPE_OF[current];
      hands?.step({ delta, cut, hurry, other: current === 'other' && (cut || weights.every(({ value }) => value < 0.2)) });
      weights.forEach((weight, i) => {
        const target = NAMES[i] === name ? 1 : 0;
        if (cut) weight.cut(target);
        else if (hands?.busy) weight.cut(hands.weight(i, target));
        else weight.step(target, delta * hasty);
        mesh.morphTargetInfluences![first + i] = weight.value * leaving(morph);
      });
      hands?.draw(weights, i => NAMES[i] === name ? 1 : 0, leaving(morph));
      const formed = name ? weights[NAMES.indexOf(name)].value : 0;
      // It lands as it takes its shape: past its size by a few percent, and back.
      if (flying && (hands?.landing ?? true) && (name ? formed : 1 - Math.min(1, weights.reduce((sum, { value }) => sum + value, 0))) > 0.86) {
        flying = false;
        if (!cut) knock.hit(1);
      }
      const picture = current && pictures.get(current);
      // Scrolling lets the picture sink back before the slab turns into the folder.
      const folding = THREE.MathUtils.smoothstep(morph, 0.005, 0.1);
      const blades = Boolean(name && SHAPES[name].blades);
      // The parts go in first, and then the page closes. Blades shut at once.
      // Not the room's: its picture goes while it lies under the floor, so that no other word stands by it as the cover shuts.
      const away = props?.away ?? 1, folds = ROOM3D && current === 'planner';
      if (!folds || cut || away <= 0 || away >= 1 || scrolled > 0.005) plain = false;
      if (folds && kind !== current) plain = true;
      const flat = alike ? formed + weights[NAMES.indexOf('slab')].value : formed;
      const up = Boolean(name && picture && !plain && (kind === current || (!cut && !blades && props && away < 0.5)) && flat > 0.94 && formed > (alike ? 0.35 : 0.9) && !hands?.busy);
      const dressed = props?.has(current) ?? false;
      const before = shown;
      if (cut) shown = up ? 1 : 0;
      else shown = THREE.MathUtils.clamp(shown + (up ? delta / (blades ? SHUTTER.seconds : current === 'planner' && ROOM3D ? 0.26 : hands?.moves(current) ? 0.5 : 0.6) : -delta / (ROOM3D && current === 'planner' ? 0.15 : 0.2)), 0, 1);
      if (cut) kick.cut();
      else {
        if (blades && up && before < SHUTTER.press && shown >= SHUTTER.press) kick.hit(2);
        kick.step(delta);
      }
      // A sheet that is carried off never closes: the clay lets go of it.
      const lets = Boolean(carry && current && current === carried && !cut && morph < 0.9);
      if (name && picture) {
        const shape = SHAPES[name];
        faceUniforms.picture.value = picture;
        faceUniforms.slabHalf.value.set(shape.width / 2, shape.height / 2);
        faceUniforms.pictureHalf.value.set(shape.picture.width / 2, shape.picture.height / 2);
        faceUniforms.pictureAt.value.set(shape.picture.x ?? 0, shape.picture.y);
        faceUniforms.corner.value = shape.picture.corner;
        // They stay behind when the sheet goes, and sink with the rest of the shape.
        faceUniforms.buttons.value = shape.buttons && !dressed ? 1 - (carry?.held && !cut ? folding : 0) : 0;
        // The last of the pebble's bulge is still sinking as the picture comes up, or comes home from the folder.
        face.position.z = shape.depth + 0.003 + (1 - Math.min(1, flat) * (lets ? left : 1)) * 0.62;
      }
      const slabNow = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      carry?.update({
        delta, morph, scrolled, carried, open, cut,
        on: current && name && picture && (cut || (props?.away ?? 1) >= 1) ? { kind: current, shown: blades && shown > 0 ? Math.max(parted(shown), 0.001) : shown, at: { ...SHAPES[name].picture, z: face.position.z } } : null,
        folder: folderAt(morph), slab: slabNow * leaving(morph),
      });
      const taken = !cut && Boolean(carry?.held);
      const visible = lets || taken ? shown : Math.min(shown, 1 - folding);
      faceUniforms.taken.value = taken ? 1 : 0;
      // The clay's own kind now, or nothing when it is about to be another.
      props?.update({ delta, pushed: Math.max(0, push.value), kind: !taken && kind === current && wish === current ? current : null, formed, shown: visible, front: face.position.z, morph, scrolled, chosen: current === carried, near: lets ? HOME : 0.06, cut });
      if (blades) {
        // The picture lies whole behind them.
        const wide = parted(visible), well = THREE.MathUtils.smoothstep(visible, SHUTTER.from, SHUTTER.there);
        faceUniforms.shown.value = well > 0 ? 1 : 0;
        faceUniforms.iris.value.set(
          IRIS.shut * well + (IRIS.clear + 0.05 - IRIS.shut) * THREE.MathUtils.smoothstep(wide, 0, 0.8), IRIS.clear * wide,
          IRIS.turn * wide, visible < 1 ? Math.max(0.001, Math.min(1, well * 6) * (1 - THREE.MathUtils.smoothstep(wide, 0.6, 1))) : 0);
      } else {
        faceUniforms.shown.value = THREE.MathUtils.smoothstep(visible, 0, 1);
        faceUniforms.iris.value.w = 0;
      }
      faceUniforms.light.value.copy(light);
      // Drawn once with nothing showing, so the chip has it ready.
      const stage = props?.stage, posed = stage?.posed ?? 0;
      face.visible = (visible > 0 && !stage?.lent && !(taken && folding >= 1)) || !warm;
      warm = true;
      // A room takes longer to fold, so the next word comes while it does, but never by the old picture. Beside the clay it waits for the cover's corner to pass.
      if (hurry) tell(false, kind);
      else if (folds && kind !== current && shown <= 0 && (props?.away ?? 0) > (sideways.matches ? 0.72 : 0.35)) tell(Boolean(kind && pictures.has(kind)), kind);
      else tell(Boolean(name && picture) && folding < 0.5);

      squeezeFor = Math.max(0, squeezeFor - delta);
      const give = cut ? 0 : press.step(pressed ? 1 : 0, delta);
      const slabbed = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0));
      if (cut) push.cut(); else push.step(delta, sinking || (pressed && pressedFor < Infinity) ? 1 : 0);
      if (!pressed && pressedFor > 2) pressedFor = Infinity;
      if (stage?.lent) gives = 0;
      else {
        // Flat by the time the floor is laid over it, and not all at once when that is gone again.
        const most = folds ? 1 - THREE.MathUtils.smoothstep(shown, 0.3, 0.95) : 1;
        gives = cut ? most : Math.min(most, gives + delta / 0.15);
      }
      dent.value.z = gives * push.value * THREE.MathUtils.lerp(DENT.pebble, DENT.slab, slabbed) * leaving(morph);
      const squash = cut ? 0 : squeeze.step(squeezeFor > 0 ? 1.6 : 0, delta) * (1 - morph);
      if (cut) knock.cut(); else knock.step(delta);
      const over = knock.value * leaving(morph);
      const spread = 1 / Math.sqrt(1 - 0.12 * give), widen = 1 / Math.sqrt(1 - 0.12 * squash);
      const total = Math.min(1, weights.reduce((sum, { value }) => sum + value, 0)) * leaving(morph);
      // Held in its own way, beyond what its shape already does.
      const more = (key: keyof Look) => {
        const own = current && lookOf(current)[key];
        // A room is held in its own way only as far as it has unfolded, and at the same pace.
        const whole = ROOM3D && current === 'planner';
        const by = whole ? (sideways.matches ? (COVER_BESIDE[key] ?? own!) - own! : 0) : current ? ((sideways.matches ? BESIDE[current]?.[key] : undefined) ?? (dressed ? LOOK[current][key] : own!)) - own! : 0;
        if (cut) held[key].cut(by); else held[key].step(by, delta);
        return (held[key].value + (whole ? ((sideways.matches ? ROOM_BESIDE : ROOM_LOOK)[key] - own! - by) * posed : 0)) * leaving(morph);
      };
      pivot.copy(stage?.pivot ?? NOWHERE).multiplyScalar(leaving(morph));
      const zoom = 1 + more('zoom') + weights.reduce((sum, { value }, i) => sum + (SHAPES[NAMES[i]].zoom - 1) * value, 0) * leaving(morph);
      model.scale.set(spread * widen, spread * (1 - 0.12 * squash), (1 - 0.12 * give) * widen).multiplyScalar(zoom * (1 + over));
      pose.yaw = POSE.yaw * total + more('yaw') + pressAt.x * 0.07 * give;
      pose.pitch = POSE.pitch * total + more('pitch') - pressAt.y * 0.07 * give - kick.value * 0.6 * leaving(morph);

      pose.side = more('side');
      // Pushed away as it spreads, or it would seem to grow.
      pose.back = -0.22 * give - kick.value * leaving(morph);
      // Down as it gathers itself, up as it lands.
      pose.up = (over * 0.9 - squash * 0.035 - (stage?.dip ?? 0)) * leaving(morph);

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
      if (cut) landing.cut(); else landing.step(delta);
      pose.up += more('up') + landing.value * morph - (cut ? 0 : carry?.down ?? 0);
      // Under a room it is as deep as its floor.
      width = THREE.MathUtils.lerp(width, 2.3, posed);
      depth = THREE.MathUtils.lerp(depth, 1.15, posed);
      const loose = 1 + high * 2.4 + height * 0.25;
      const under = more('under');
      shadow.scale.set(width * loose, (depth + under * 5) * loose, 1);
      shadow.position.y = GROUND + height * 0.55 - under;
      shadow.position.z = under * 4;
      shadowUniforms.strength.value = 0.3 * Math.max(0, 1 - high * 5) * (1 - height * 0.35) * seen * (1 - Math.min(1, open * 4));
      shadow.visible = shadowUniforms.strength.value > 0.002;
    },
    dispose() {
      gone = true;
      window.clearTimeout(waking);
      props?.dispose();
      carry?.dispose();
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
