import * as THREE from 'three';
import { loft, solid, vec, type FlatPoint, type Ramp } from '@/components/team/headKit';

/** Tools for the place, on top of the kit behind the founders' heads. Units follow the heads. */
export const PURPLE: Ramp = ['#3b1591', '#6d2fe6', '#9b69ff'];
export const INK: Ramp = ['#0b0a12', '#1d1b27', '#3d3a4e'];
/** Every second roof tile, a step up from ink. */
export const SLATE: Ramp = ['#14121c', '#2b2838', '#4a465e'];
export const LILAC: Ramp = ['#a593b4', '#d8cbe3', '#ffffff'];
/** Lilac in the shade: corner stones, fences, anything pale that should stay behind. */
export const STONE: Ramp = ['#8f7aa3', '#c3b3d1', '#e4dbec'];
/** Grass and the first leaves, light enough to show on the ground. */
export const GRASS: Ramp = ['#5a2f8f', '#7d50ab', '#a07bc4'];
/** Leaves, in the page's own dark purple, so the door and the sign stay the brightest things. */
export const LEAF: Ramp = ['#310c5d', '#4f2580', '#7d50ab'];
/** A pane with the light off, and on. */
export const DUSK: Ramp = ['#4a4458', '#6d6480', '#a593b4'];
export const GLOW: Ramp = ['#ffd9b8', '#ffe9d6', '#fff6ec'];
/** The light tone of Jaden's skin: the only warm light in the place. */
export const WARM = '#ffe0c4';
/** The page's purple. The cut front of the ground is exactly this. */
export const SHEET = '#310c5d';
export const FLOOR = -1.08;
/** The ground, its shadows and its patches of light all lie this little below what stands on them, so none of them cuts through a shoe or a step. */
export const GROUND = FLOOR - .018;
export const REST_YAW = -0.4;
/** The same as headKit's own. */
const LIGHT = vec(-0.55, 0.75, 0.75).normalize();

export type V = THREE.Vector3;
/** y is the foot, z the front. `top` narrows the head, `lean` tips it forward, `cut` pushes each face's middle out. */
export type Box = { x: number; y: number; z: number; w: number; h: number; d: number; top?: number; lean?: number; cut?: number };
export const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); if (parts.length) g.add(...parts); return g; };
export const flat = (hex: string): Ramp => [hex, hex, hex];

/** Four corners: front left, front right, back right, back left. */
export const quad = (x: number, y: number, z: number, w: number, d: number): V[] =>
  [vec(x - w / 2, y, z), vec(x + w / 2, y, z), vec(x + w / 2, y, z - d), vec(x - w / 2, y, z - d)];

/** A hand cut block. Each face fans out from a point pushed off centre, so no face is one flat tone. */
export function hewn({ x, y, z, w, h, d, top = 1, lean = 0, cut = 0 }: Box, ramp: Ramp, seed = 0) {
  const lo = quad(x, y, z, w, d), hi = quad(x, y + h, z + lean - (d - d * top) / 2, w * top, d * top);
  if (!cut) return solid(loft([lo, hi]), ramp);
  const tris: V[] = [];
  const face = (p: V[], n: number) => {
    const s = 0.5 + 0.16 * Math.sin(n * 2.4 + seed), t = 0.5 + 0.16 * Math.cos(n * 1.7 + seed * 1.3);
    const m = p[0].clone().lerp(p[1], s).lerp(p[3].clone().lerp(p[2], s), t);
    m.addScaledVector(p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])).normalize(), cut);
    for (let i = 0; i < 4; i++) tris.push(p[i], p[(i + 1) % 4], m);
  };
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([lo[i], lo[j], hi[j], hi[i]], i); }
  face(hi, 5); face([lo[3], lo[2], lo[1], lo[0]], 6);
  return solid(tris, ramp);
}

/** Lights each face of a cut block as one, so warm light ends on an edge and never part of the way across a wall. */
export function whole<T extends THREE.Object3D>(block: T): T {
  block.traverse(part => {
    const geometry = (part as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!geometry) return;
    const { position } = geometry.attributes, at = Array.from({ length: position.count }, (_, i) => vec(0, 0, 0).fromBufferAttribute(position, i));
    // Four facets to a face, as `hewn` cuts them.
    geometry.userData.centres = Array.from({ length: at.length / 3 }, (_, i) => { const from = Math.floor(i / 4) * 12; return at.slice(from, from + 12).reduce((sum, p) => sum.add(p), vec(0, 0, 0)).divideScalar(12); });
  });
  return block;
}

/** Any flat outline, given a thickness. Faces the front, z is its back. */
export const cutout = (points: readonly FlatPoint[], x: number, y: number, z: number, size: number, depth: number, ramp: Ramp) =>
  solid(loft([z, z + depth].map(at => points.map(([a, b]) => vec(x + a * size, y + b * size, at)))), ramp);

const circle = (sides: number, turn = 0.5) => Array.from({ length: sides }, (_, i) => {
  const a = (i + turn) / sides * Math.PI * 2; return [Math.cos(a), Math.sin(a)] as const;
});
/** A many sided disc facing the front: lenses, dials, round windows. */
export const drum = (x: number, y: number, z: number, r: number, depth: number, ramp: Ramp, sides = 8, taper = 0.86) =>
  solid(loft([[r, z], [r * taper, z + depth]].map(([size, at]) => circle(sides).map(([a, b]) => vec(x + a * size, y + b * size, at)))), ramp);
/** Turned on a wheel: [height, radius] from the foot up. Vases, trees, fruit. `rough` knocks it out of round. */
export const turned = (x: number, y: number, z: number, profile: readonly FlatPoint[], ramp: Ramp, sides = 6, rough = 0, seed = 0) =>
  solid(loft(profile.map(([up, r], row) => circle(sides, row % 2 / 2 + seed).map(([a, b], i) => {
    const k = r * (1 + rough * Math.sin(i * 2.7 + seed * 3 + row)); return vec(x + a * k, y + up, z + b * k);
  }))), ramp);
/** A straight bar between two points, for ladders, cranes and arms. */
export function bar(from: V, to: V, thick: number, ramp: Ramp) {
  const along = to.clone().sub(from).normalize(), side = along.clone().cross(Math.abs(along.y) > 0.9 ? vec(0, 0, 1) : vec(0, 1, 0)).normalize(), up = side.clone().cross(along);
  const at = (p: V) => ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([a, b]) => p.clone().addScaledVector(side, a * thick / 2).addScaledVector(up, b * thick / 2));
  return solid(loft([at(from), at(to)]), ramp);
}

/** Marks a part that has to stay one colour, like the stripes of an awning. */
export const plain = <T extends THREE.Object3D>(root: T): T => { root.traverse(part => { part.userData.plain = true; }); return root; };
type Tint = (centre: V, normal: V, colour: THREE.Color) => void;
/** How far things can turn from the front, there and back. */
const SWING = [-0.95, 0.15] as const;
type Painted = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
const isPainted = (part: THREE.Object3D): part is Painted => (part as Painted).isMesh && (part as Painted).material.vertexColors;
const mesh = (positions: number[], tones: number[][]) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const made = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  made.userData.tones = tones.map(tone => new THREE.Float32BufferAttribute(tone, 3));
  geometry.setAttribute('color', made.userData.tones[0]);
  return made;
};
/**
 * Joins the parts of one layer into one mesh, so it is one draw. Each tint can
 * recolour a facet once, by where it is, and gives the mesh one set of colours:
 * `tone` swaps them. Facets that can never be seen from the front are dropped,
 * for a thing that turns with the place, or by `swing` either way. Pictures (eyes, lettering) stay separate.
 * A `plain` part keeps its own colours, whatever the light does.
 */
export function bake(root: THREE.Object3D, tints: (Tint | undefined)[] = [undefined], swing?: number) {
  const yaws = swing === undefined ? [SWING[0], REST_YAW, SWING[1]] : [-swing, 0, swing];
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), positions: number[] = [], tones: number[][] = tints.map(() => []), keep: THREE.Object3D[] = [];
  const spare = [vec(0, 0, 0), vec(0, 0, 0), vec(0, 0, 0)], normal = vec(0, 0, 0), side = vec(0, 0, 0), colour = new THREE.Color();
  root.traverse(part => {
    if (!(part as THREE.Mesh).isMesh) return;
    const at = back.clone().multiply(part.matrixWorld);
    if (!isPainted(part)) { const copy = part.clone(); at.decompose(copy.position, copy.quaternion, copy.scale); keep.push(copy); return; }
    const { position, color } = part.geometry.attributes;
    for (let i = 0; i < position.count; i += 3) {
      spare.forEach((point, k) => point.fromBufferAttribute(position, i + k).applyMatrix4(at));
      normal.copy(spare[1]).sub(spare[0]).cross(side.copy(spare[2]).sub(spare[0]));
      if (normal.lengthSq() < 1e-12) continue;
      normal.normalize();
      if (yaws.every(yaw => normal.z * Math.cos(yaw) - normal.x * Math.sin(yaw) + normal.y * 0.2 < -0.22)) continue;
      // A facet that was cut in two is lit as the whole one, so the join does not show.
      const centre = (part.geometry.userData.centres as V[] | undefined)?.[i / 3] ?? spare[0].clone().add(spare[1]).add(spare[2]).divideScalar(3);
      for (const point of spare) positions.push(point.x, point.y, point.z);
      tints.forEach((tint, n) => {
        colour.fromBufferAttribute(color, i);
        if (!part.userData.plain) tint?.(centre, normal, colour);
        for (let k = 0; k < 3; k++) tones[n].push(colour.r, colour.g, colour.b);
      });
    }
    part.geometry.dispose(); part.material.dispose();
  });
  return group(mesh(positions, tones), ...keep);
}
/**
 * Cuts every part along flat planes, keeps what is on the side each normal
 * points to, and closes the cut faces in one colour. The facets keep their own
 * shading, so pieces put back together look like the whole. For parts without hollows.
 */
export function carve(root: THREE.Object3D, cuts: readonly (readonly [V, number])[], inside: string) {
  root.updateMatrixWorld(true);
  const { r, g, b } = new THREE.Color(inside), out = group();
  root.traverse(part => {
    if (!isPainted(part)) return;
    const { position, color } = part.geometry.attributes;
    let facets = Array.from({ length: position.count / 3 }, (_, i) => {
      const at = [0, 1, 2].map(k => vec(0, 0, 0).fromBufferAttribute(position, i * 3 + k).applyMatrix4(part.matrixWorld));
      return { at, tone: [color.getX(i * 3), color.getY(i * 3), color.getZ(i * 3)], centre: (part.geometry.userData.centres as V[] | undefined)?.[i] ?? at[0].clone().add(at[1]).add(at[2]).divideScalar(3) };
    });
    for (const [normal, along] of cuts) {
      const rim: V[] = [], kept: typeof facets = [];
      for (const { at, tone, centre } of facets) {
        const left: V[] = [];
        at.forEach((p, i) => {
          const q = at[(i + 1) % at.length], here = normal.dot(p) - along, there = normal.dot(q) - along;
          if (here >= 0) left.push(p);
          if (here * there < 0) { const cross = p.clone().lerp(q, here / (here - there)); left.push(cross); rim.push(cross); }
        });
        for (let i = 2; i < left.length; i++) kept.push({ at: [left[0], left[i - 1], left[i]], tone, centre });
      }
      if (rim.length > 2) {
        const middle = rim.reduce((sum, p) => sum.add(p), vec(0, 0, 0)).divideScalar(rim.length), u = normal.clone().cross(Math.abs(normal.y) > .9 ? vec(1, 0, 0) : vec(0, 1, 0)).normalize(), v = normal.clone().cross(u);
        const angle = (p: V) => Math.atan2(p.clone().sub(middle).dot(v), p.clone().sub(middle).dot(u));
        rim.sort((p, q) => angle(p) - angle(q));
        // Wound to face away from what was kept, and inside it on every side, so it never shows through the join.
        const tuck = (gap: number) => Math.sign(gap) * Math.min(Math.abs(gap) / 2, Math.max(Math.abs(gap) * .012, .006));
        const inner = rim.map(p => vec(p.x + tuck(middle.x - p.x), p.y + tuck(middle.y - p.y), p.z + tuck(middle.z - p.z)).addScaledVector(normal, .003)), hub = middle.clone().addScaledVector(normal, .003);
        inner.forEach((p, i) => kept.push({ at: [hub, inner[(i + 1) % inner.length], p], tone: [r, g, b], centre: middle }));
      }
      facets = kept;
    }
    if (!facets.length) return;
    const piece = mesh(facets.flatMap(({ at }) => at.flatMap(p => [p.x, p.y, p.z])), [facets.flatMap(({ tone }) => [...tone, ...tone, ...tone])]);
    piece.geometry.userData.centres = facets.map(({ centre }) => centre);
    piece.userData = { plain: part.userData.plain };
    out.add(piece);
  });
  return out;
}
/** Puts on one of the sets of colours a baked layer was given. */
export const tone = (root: THREE.Object3D, level: number) => root.traverse(part => {
  const tones = part.userData.tones as THREE.BufferAttribute[] | undefined;
  if (tones && isPainted(part)) part.geometry.setAttribute('color', tones[Math.min(level, tones.length - 1)]);
});
/** Everything that is standing still, joined into one draw. `undo` gives the parts back when something has to move. */
export function freeze(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), positions: number[] = [], colours: number[] = [], hidden: THREE.Object3D[] = [], v = vec(0, 0, 0);
  root.traverseVisible(part => {
    // The envelope's dashes change on every key, so they stay out of it.
    if (!isPainted(part) || part.userData.loose) return;
    const { position, color } = part.geometry.attributes, at = back.clone().multiply(part.matrixWorld), count = Math.min(position.count, part.geometry.drawRange.count);
    for (let i = 0; i < count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(at); positions.push(v.x, v.y, v.z); colours.push(color.getX(i), color.getY(i), color.getZ(i)); }
    hidden.push(part);
  });
  hidden.forEach(part => { part.visible = false; });
  const whole = mesh(positions, [colours]);
  root.add(whole);
  return () => { root.remove(whole); whole.geometry.dispose(); whole.material.dispose(); hidden.forEach(part => { part.visible = true; }); };
}

/** The back edge of the ground, in the place's own turned axes. No shadow goes past it. */
export const BACK = -1.75;
/** Shadows lie on top of the light that falls on the ground, so a thing standing in the light still throws one. */
const SHADE = .012;
/** A flat polygon lying on the ground. */
export function patch(points: readonly FlatPoint[], colour: string, up: number) {
  const cos = Math.cos(REST_YAW), sin = Math.sin(REST_YAW), far = ([x, z]: FlatPoint) => z * cos - x * sin - BACK;
  const inside = points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length], a = far(p), b = far(q), t = a / (a - b);
    const cross: FlatPoint = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [cross] : [])];
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(inside.slice(1, -1).flatMap((_, i) => [inside[0], inside[i + 2], inside[i + 1]].map(([x, z]) => vec(x, GROUND + up, z))));
  const { r, g, b } = new THREE.Color(colour);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => [r, g, b]).flat(), 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
/** What a thing throws on the ground: every corner slid along the light, then the outline of those points. No blur. */
export function shadow(...things: THREE.Object3D[]) {
  return group(...things.map(thing => {
    thing.updateMatrixWorld(true);
    const points: FlatPoint[] = [], v = vec(0, 0, 0);
    thing.traverse(part => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        const slide = Math.max(0, v.y - FLOOR) / LIGHT.y * 0.5;
        points.push([v.x - LIGHT.x * slide, v.z - LIGHT.z * slide]);
      }
    });
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o: FlatPoint, a: FlatPoint, b: FlatPoint) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list: FlatPoint[]) => {
      const edge: FlatPoint[] = [];
      for (const p of list) { while (edge.length > 1 && turn(edge[edge.length - 2], edge[edge.length - 1], p) <= 1e-3) edge.pop(); edge.push(p); }
      return edge.slice(0, -1);
    };
    return patch([...half(points), ...half([...points].reverse())], '#220844', SHADE);
  }));
}
/** Facets by the ground step darker. Pale facets facing a lit lamp take its colour. In steps, never a blend, like the kit's own tones. */
export const mood = (lamps: V[], strength = 1): Tint => (centre, normal, colour) => {
  if (centre.y > FLOOR + 0.02 && centre.y < FLOOR + 0.16 && normal.y < 0.5) colour.multiplyScalar(0.8);
  if (Math.min(colour.r, colour.g, colour.b) < 0.28) return;
  let near = 0;
  for (const lamp of lamps) {
    const to = lamp.clone().sub(centre), far = to.length();
    if (far < 1.05 && to.divideScalar(far).dot(normal) > 0.08) near = Math.max(near, far < 0.6 ? 0.62 : 0.34);
  }
  if (near) colour.lerp(new THREE.Color(WARM), Math.min(1, near * strength));
};

/** One line if it stays readable, then two, broken at a space or after a hyphen, or through the middle of one long word, then cut short with "…". */
function lay(k: CanvasRenderingContext2D, words: string, font: string, wide: number, tall: number) {
  const width = (line: string, size: number) => { k.font = `600 ${size}px ${font}`; k.letterSpacing = `${-size * 0.05}px`; return k.measureText(line).width; };
  const shrink = (lines: string[], from: number, to: number) => {
    for (let size = from; size >= to; size -= 2) if (lines.every(line => width(line, size) <= wide)) return size;
    return 0;
  };
  const one = Math.round(tall * 0.62), two = Math.round(tall * 0.4), least = Math.round(tall * 0.25);
  // Each piece keeps the space or the hyphen it ends with.
  const parts = words.match(/[^ -]*(?:[ -]+|$)/g)?.filter(Boolean) ?? [];
  let size = shrink([words], one, two + 6);
  if (size || !words) return { size, lines: [words] };
  const splits = parts.slice(1).map((_, i) => [parts.slice(0, i + 1).join('').trimEnd(), parts.slice(i + 1).join('')]);
  splits.sort((a, b) => Math.max(a[0].length, a[1].length) - Math.max(b[0].length, b[1].length));
  if (splits.length && (size = shrink(splits[0], two, least))) return { size, lines: splits[0] };
  // One word with nowhere to break: smaller, before any of it is cut.
  if ((size = shrink([words], two + 6, least))) return { size, lines: [words] };
  // One long word: over two lines, with nothing added to it.
  if (parts.length === 1) {
    const letters = [...words], half = Math.ceil(letters.length / 2), halves = [letters.slice(0, half).join(''), letters.slice(half).join('')];
    if ((size = shrink(halves, two, least))) return { size, lines: halves };
  }
  // Still too long: as many whole words as two lines hold. A word wider than the board has to be cut through.
  const fits = (line: string) => width(`${line.trimEnd()}…`, least) <= wide;
  let first = '', line = '';
  for (const part of parts) {
    if (fits(line + part)) { line += part; continue; }
    if (line && first) break;
    if (line) { first = line.trimEnd(); line = part; if (fits(part)) continue; }
    const letters = [...part];
    while (letters.length > 1 && !fits(letters.join(''))) letters.pop();
    line = letters.join('');
    break;
  }
  const lines = [first, line].filter(Boolean);
  lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s.,;:]+$/, '')}…`;
  return { size: least, lines };
}
export type Lettering = THREE.Mesh & { write: (words: string) => void };
/** The visitor's own words on a flat board, as canvas text, never as HTML, with a hard shade under them like thick paint. `write` repaints it without touching the scene. */
export function lettering(w: number, h: number, colour: string, under: string, font: string): Lettering {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = Math.round(1024 * h / w);
  const k = canvas.getContext('2d')!, texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true })) as unknown as Lettering;
  let was: string | undefined;
  mesh.write = words => {
    if (words === was) return;
    was = words;
    k.clearRect(0, 0, canvas.width, canvas.height);
    k.fillStyle = colour; k.textAlign = 'center'; k.textBaseline = 'middle';
    const { size, lines } = lay(k, words, font, canvas.width * 0.9, canvas.height);
    k.shadowColor = under; k.shadowOffsetX = k.shadowOffsetY = size * 0.04;
    // Centred on the small letters, which is where the eye puts the middle.
    lines.forEach((line, i) => k.fillText(line, 512 + size * 0.025, canvas.height * 0.49 + (i - (lines.length - 1) / 2) * size * 1.06));
    texture.needsUpdate = true;
  };
  return mesh;
}
