import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';
import { LEAD } from '@/lib/kinds';
import { UPGRADES } from '@/lib/upgrades';
import { PRINT_GLSL } from './clayHands';

/*
 * The picture on the clay is a sheet of paper once the page is scrolled: it comes
 * off the slab, waits above while the folder forms, and drops in with its top
 * sticking out. The model is scaled and turned every frame, and the sheet with it.
 */

const { smoothstep, lerp, clamp } = THREE.MathUtils;

/** In the shut folder: how wide a sheet is, how far to the right, so the tab still shows, and how it leans. */
const WIDE = 1.4, TALL = 0.46, ASIDE = 0.2, LEAN = -0.07;
/** The top edge of the folder's cover, how far a sheet stands above it, and where the sheets lie in depth. */
const LIP = 0.57, STANDS = 0.36, INSIDE = 0.108;
/** In the open folder it is where the front paper was. Its own foot would show there, so it has some paper below its picture. */
const FANNED = 1.11, FOOT = 0.3;
const THICK = 0.018, OUTLINE = 0.018;
/** Along the way, from 0 on the clay to 1 in the folder: above the folder from here, and waiting there at `WAIT`. */
const ABOVE = 0.66, WAIT = 0.75;
/** The folder is there from this point of the scroll. The sheet drops a little before that, or it would hang about above it. */
const FOLDED = 0.92, DROPS = 0.86;
/** Its corners: round like the clay as it comes off, and as good as square among the papers. */
const ROUND = 0.1, SQUARE = 0.02;
/** How far the cover leans open for it. */
const AJAR = 0.35;
/** A fast scroll waits here for the sheet: on the way down until it is above the folder, and on the way up until it is out of it. */
const CLEAR = 0.77, OUT = 0.84;
/** The page is back at the top, and the clay is a slab again: from here the sheet goes home, and by here it is part of the clay. */
const TOP = 0.005, NEAR = 0.12;
export const HOME = 0.085;

/** Just under "i'd like", which stands above the pebble: the pebble reaches up to 1. */
const WORDS = 1.06;

/** The picture as it lies on the clay. */
export interface OnClay { width: number; height: number; x?: number; y: number; z: number; corner: number }
export interface CarryFrame {
  delta: number;
  morph: number;
  /** Where the page is scrolled to, which `morph` follows. */
  scrolled: number;
  /** What the visitor chose, never what the opening show stopped on. */
  carried: Kind | null;
  /** What the clay is, how its picture lies on it, and how far that is open. Nothing while the small parts are still out. */
  on: { kind: Kind; at: OnClay; shown: number } | null;
  /** How much of the clay is folder, and how much slab. */
  folder: number;
  slab: number;
  open: number;
  cut: boolean;
}

/** How far forward the clay reaches above a given height: in steps of 0.1, from -1 up. */
function fronts(points: THREE.BufferAttribute, from?: THREE.BufferAttribute) {
  const far = new Float32Array(22);
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i) + (from?.getY(i) ?? 0), z = points.getZ(i) + (from?.getZ(i) ?? 0);
    const step = clamp(Math.floor((y + 1) * 10), 0, 20);
    far[step] = Math.max(far[step], z);
  }
  for (let i = 20; i >= 0; i--) far[i] = Math.max(far[i], far[i + 1]);
  return (y: number) => { const at = clamp((y + 1) * 10, 0, 20), low = Math.floor(at); return lerp(far[low], far[low + 1], at - low); };
}

export function createCarry({ model, mesh, pictures, lies, light, land }: {
  model: THREE.Object3D;
  mesh: THREE.Mesh;
  pictures: Map<Kind, THREE.Texture>;
  /** How each kind's picture lies on the clay once that has its shape. */
  lies: (kind: Kind) => OnClay | null;
  light: { value: THREE.Vector3 };
  /** It has dropped into the folder. */
  land: () => void;
}) {
  const { position } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
  const pebbleFront = fronts(position), folderFront = fronts(mesh.geometry.morphAttributes.position![0] as THREE.BufferAttribute, position);

  const uniforms = {
    picture: { value: null as THREE.Texture | null },
    /** The sheet as it is cut, its foot included, and the whole picture it is cut from. */
    size: { value: new THREE.Vector2() },
    whole: { value: new THREE.Vector2(1, 1) },
    foot: { value: 0 },
    corner: { value: 0 },
    line: { value: 0 },
    blank: { value: 0 },
    /** Where the cover's edge crosses it, how it leans there, and how dark it is down behind it. */
    tuck: { value: new THREE.Vector3() },
    light,
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform vec2 size;
      uniform float foot;
      varying vec2 vPlace;
      varying float vSide;
      varying vec3 vNormalWorld;
      void main() {
        vPlace = position.xy * size - vec2(0.0, foot * 0.5);
        vSide = normal.z;
        vNormalWorld = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    // The light on it is the light on the clay's own picture, so nothing changes as it comes off.
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 size;
      uniform vec2 whole;
      uniform float foot;
      uniform float corner;
      uniform float line;
      uniform float blank;
      uniform vec3 tuck;
      uniform vec3 light;
      varying vec2 vPlace;
      varying float vSide;
      varying vec3 vNormalWorld;${UPGRADES.hands ? PRINT_GLSL : ''}
      float speck(vec2 cell) { return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        const vec3 INK = vec3(0.192, 0.047, 0.365);
        vec2 past = abs(vPlace + vec2(0.0, foot * 0.5)) - size * 0.5 + corner;
        float away = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - corner;
        float soft = max(fwidth(away), 0.0001);
        vec3 paper = vec3(0.945, 0.937, 0.949);
        float printed = (1.0 - blank) * smoothstep(-0.5, 0.5, (vPlace.y + whole.y * 0.5) / max(fwidth(vPlace.y), 0.0001)) * step(0.5, vSide);
        // Inside its line, which would cut into the logos along the top.
        vec3 color = mix(paper, texture2D(picture, vPlace / (whole - line * 2.0) + 0.5).rgb, printed);
        float grain = speck(floor(vPlace * 460.0)) - 0.5;
        float lit = 0.9 + 0.12 * max(dot(vNormalWorld, normalize(light)), 0.0);
        color *= mix(min(lit + 0.05, 1.0), lit, printed) * (1.0 + grain * 0.015);
        float over = vPlace.y - vPlace.x * tuck.y - tuck.x;
        color *= 1.0 - tuck.z * vec3(0.5, 0.58, 0.42) * exp(-max(over, 0.0) * 16.0);
        color = mix(color, INK, smoothstep(-0.5, 0.5, (away + line) / soft) * step(0.0001, line));
${UPGRADES.hands ? `
        // "something else" has no picture. The thumb that went into the clay has left its print on the paper.
        if (blank > 0.5 && vSide > 0.5) {
          vec2 at = (vPlace - vec2(-0.02, size.y * 0.5 - foot * 0.5 - 0.185)) / 0.2;
          at = vec2(at.x * 0.94 + at.y * 0.34, at.y * 0.94 - at.x * 0.34);
          float fine = max(fwidth(at.x), fwidth(at.y)) * 6.0, lines = smoothstep(-0.35 - fine, -0.35 + fine, printAt(at));
          float pad = 1.0 - smoothstep(0.62, 0.8, length(at * vec2(1.25, 0.9)) + (speck(floor(vPlace * 90.0)) - 0.5) * 0.08);
          color = mix(color, vec3(0.373, 0.145, 0.6), lines * pad * (0.82 + grain * 0.3));
        }` : ''}
        if (abs(vSide) < 0.5) color = INK;
        // Its thin side is there along the straight, and stops where the corner turns.
        float edge = abs(vSide) < 0.5 ? 1.0 - smoothstep(0.0, 0.002, away) : 1.0 - smoothstep(-soft, 0.0, away);
        gl_FragColor = vec4(color, corner > 0.0 ? edge : 1.0);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  sheet.renderOrder = 1;
  sheet.frustumCulled = false;
  // Pressed only where it stands in the folder. On the clay, the clay is pressed.
  sheet.raycast = (raycaster, hits) => { if (held && way > WAIT) THREE.Mesh.prototype.raycast.call(sheet, raycaster, hits); };
  model.add(sheet);
  const box = new THREE.Box3(), edge = new THREE.Vector3();

  /** What is on the sheet, and where it lay on the clay. */
  let held: Kind | null = null, from: OnClay = { width: WIDE, height: WIDE * 0.56, y: 0, z: 0, corner: 0 };
  /** Half as thick as the slab it lay on, how far along it is, how far it has come up from behind the cover, and how far its picture is open. */
  let thick = 0.06, way = 0, up = 1, opened = 1, ajar = 0, warm = false;

  const take = (kind: Kind) => {
    held = kind;
    uniforms.picture.value = pictures.get(kind) ?? null;
    uniforms.blank.value = LEAD[kind] ? 0 : 1;
    from = lies(kind) ?? from;
    thick = from.z - 0.003;
  };

  /** Puts the sheet where it is along the way. */
  function place({ morph, folder, slab, open }: CarryFrame) {
    const blank = uniforms.blank.value > 0, tall = !blank && from.height > from.width;
    const width = tall ? TALL : WIDE, ratio = blank ? 0.56 : from.height / from.width;
    const off = blank ? 1 : smoothstep(way, 0, 0.12);
    const shrink = smoothstep(way, 0.1, 0.45), rise = smoothstep(way, 0.4, ABOVE);
    const drop = clamp((way - WAIT) / (1 - WAIT), 0, 1), fall = drop * drop;
    // A tall one would leave the canvas above the folder at its full size.
    const small = lerp(tall ? 0.85 : 1, 1, drop);
    const w = lerp(from.width, width * small, shrink), h = lerp(from.height, width * ratio * small, shrink);
    const foot = FOOT * open, cutTo = smoothstep(opened, 0, 1);

    // Over the cover's edge by both its lower corners, a little lower as that leans away, then down behind it.
    const over = LIP + 0.005 + (w / 2) * -LEAN + h / 2 - 0.05 * (ajar / AJAR), rest = lerp(LIP + STANDS, FANNED, open) - h / 2;
    let y = lerp(lerp(from.y, 0, shrink), over, rise);
    y = lerp(y, rest, fall) - 0.45 * (1 - up) * (1 - up);
    const x = (from.x ?? 0) * (1 - shrink) + ASIDE * rise * (1 - open), lean = LEAN * rise;

    // Ahead of the clay under it, which is round in between, and of the cover until it is above that.
    const base = y - h / 2, clay = pebbleFront(base) * Math.max(0, 1 - folder - slab) + folderFront(base) * folder + thick * slab;
    const cover = morph > 0.75 ? 0.19 + (smoothstep(morph, 0.75, 1) - 1) * 0.14 : 0;
    const ahead = Math.max(from.z + 0.1 * off, Math.max(clay, cover * (1 - smoothstep(way, ABOVE - 0.02, WAIT))) + 0.03 * off);
    const free = smoothstep(way, 0.4, WAIT);
    // Between the clay and the cover, which is still on its way forward when the sheet drops.
    const behind = pebbleFront(LIP) * Math.max(0, 1 - folder - slab) + folderFront(LIP) * folder;
    const inside = Math.min(INSIDE, Math.max(behind + 0.012, INSIDE + (smoothstep(morph, 0.75, 1) - 1) * 0.14));
    const z = lerp(lerp(ahead, Math.max(clay + 0.03, inside), free * smoothstep(way, ABOVE - 0.02, WAIT)), inside, smoothstep(drop, 0, 0.15));

    sheet.scale.set(Math.max(w * cutTo, 1e-4), Math.max(h * cutTo + foot, 1e-4), Math.max(THICK * off, 1e-3));
    sheet.rotation.set(-0.1 * smoothstep(way, 0.08, 0.3) * (1 - rise), 0, lean);
    sheet.position.set(x, y, z);
    sheet.translateY(-foot / 2);
    uniforms.size.value.set(sheet.scale.x, sheet.scale.y);
    uniforms.whole.value.set(w, h);
    uniforms.foot.value = foot;
    const line = OUTLINE * off;
    // Rounder at once, so it stays inside the clay it leaves. A phone's screen keeps its own round corners, with the line outside them.
    const paper = tall ? from.corner * w / from.width + line : lerp(lerp(from.corner, ROUND, off), SQUARE, smoothstep(way, 0.3, ABOVE));
    uniforms.corner.value = blank ? 0 : Math.min(Math.min(w, h) * cutTo / 2, lerp(0.22, paper, cutTo));
    uniforms.line.value = line;
    uniforms.tuck.value.set(LIP - y, -lean, 0.55 * smoothstep(drop, 0.5, 1) * (1 - open));
    box.min.set(x - w / 2, y - h / 2, z - THICK);
    box.max.set(x + w / 2, y + h / 2 + 0.04, z + THICK);
  }

  return {
    /** How far the clay may fold in this frame. A sheet that is still in front of it, or still inside the folder, would go through it. */
    hold(morph: number, before: number) {
      if (!held) return morph;
      if (morph > before) return uniforms.blank.value || way >= ABOVE - 0.01 ? morph : Math.min(morph, Math.max(before, CLEAR));
      return way > WAIT + 0.02 && up > 0 ? Math.max(morph, Math.min(before, uniforms.blank.value ? 0.9 : OUT)) : morph;
    },
    /** The sheet is out, so the clay has no picture and the folder one paper less. */
    get held() { return held; },
    /** The clay keeps its shape until the sheet is back on it. */
    homing: (wish: Kind | null, morph: number) => held !== null && held !== wish && way < WAIT && morph <= 0.12,
    /** How far the cover leans open for it. */
    get ajar() { return ajar; },
    /** The folder waits a little lower while the sheet is above it, which also keeps that on the canvas. */
    get down() { return held && !uniforms.blank.value ? 0.2 * smoothstep(way, 0.4, ABOVE) * (1 - smoothstep(way, WAIT, 1)) : 0; },
    /** Whether the sheet stands as high as the words above the clay, as it is drawn now. */
    over(camera: THREE.Camera) {
      if (!held) return false;
      return [-0.5, 0.5].some(side => {
        sheet.localToWorld(edge.set(side, 0.5, 0.5));
        return edge.y * camera.position.z / (camera.position.z - edge.z) > WORDS;
      });
    },
    /** Grows the folder's box by what stands out of it. */
    fit(to: THREE.Box3) { if (held && way > WAIT && up > 0.5) to.union(box); },
    update(frame: CarryFrame) {
      const { delta, morph, scrolled, carried, on, open, cut } = frame;
      // The clay follows the page. On the way up the sheet goes by the page, and so has left before the folder has.
      const page = Math.min(morph, scrolled), back = scrolled <= TOP;
      const ready = carried !== null && (!LEAD[carried] || pictures.has(carried));
      if (cut) {
        held = null;
        if (ready && morph > FOLDED) { take(carried); way = up = opened = 1; }
        ajar = 0;
      } else if (!held) {
        if (ready && on && on.kind === carried && on.shown > 0 && page > TOP && morph < 0.9) {
          take(carried);
          from = on.at; way = 0; up = 1; opened = on.shown;
        } else if (ready && page > FOLDED) {
          // Chosen, or its picture here, too late to come off the clay: up from behind the cover.
          take(carried);
          way = 1; up = 0; opened = 1;
        }
      }
      if (held && !cut) {
        const blank = uniforms.blank.value > 0, right = held === carried;
        // A new choice: home if the clay is still there, down behind the cover, or shut where it is.
        const home = !right && morph <= 0.12, sink = (!right || (blank && page < FOLDED)) && way >= 1;
        if (way >= 1 && (sink || up < 1)) {
          up = clamp(up + delta * (sink ? -1 / 0.16 : 1 / 0.35) * (open > 0.02 ? 2 : 1), 0, 1);
          if (up <= 0) held = null;
        } else {
          let to = home || (back && morph <= NEAR) ? 0 : page > DROPS || open > 0.02 ? 1 : Math.min(WAIT, Math.max(0, morph - 0.005) / (DROPS - 0.025) * WAIT);
          // Not down before the cover is open, nor down in front of it while it is.
          if (way <= WAIT && open <= 0.02 && ajar < AJAR * 0.8) to = Math.min(to, WAIT);
          if (way >= ABOVE && ajar > 0.05) to = Math.max(to, ABOVE);
          // Never faster than it can be seen, but at once if the folder is already being opened.
          const fast = open > 0.02 ? 6 : to < way ? 2.5 : way >= WAIT ? (1 - WAIT) / 0.25 : 1.25;
          const before = way;
          way += clamp(to - way, -fast * delta, fast * delta);
          if (way >= 1 && before < 1) land();
          opened = clamp(opened + (right || home ? delta / 0.6 : -delta / 0.2), 0, 1);
          if (opened <= 0 || (way <= 0 && (home || morph <= (back ? HOME : TOP)))) held = null;
        }
      }
      // On the way up it shuts as soon as the sheet is out, or it would be a dark patch on the clay that swallows it.
      const rising = scrolled < morph;
      const leaning = held && !uniforms.blank.value && !cut && open <= 0.02 && way >= (rising ? CLEAR : ABOVE) && way < 1 && morph > DROPS - 0.06;
      ajar = cut ? 0 : lerp(ajar, leaning ? AJAR : 0, 1 - Math.exp(-delta * (leaning ? 20 : rising ? 32 : 14)));
      if (held) place(frame);
      else if (!warm) sheet.scale.setScalar(1e-4);
      // Drawn once with nothing showing, so the chip has it ready.
      sheet.visible = held !== null || !warm;
      warm = true;
    },
    dispose() {
      model.remove(sheet);
      sheet.geometry.dispose();
      material.dispose();
    },
  };
}
