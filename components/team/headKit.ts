import * as THREE from 'three';

/** Dark, mid and light. A facet takes one flat tone from where it faces, so no lights are needed. */
export type Ramp = readonly [string, string, string];
export type Point = readonly [number, number, number];
export type FlatPoint = readonly [number, number];
/** x, y, z, half width, and an optional thickness. */
export type LockPoint = readonly number[];

export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const LIGHT = vec(-0.55, 0.75, 0.75).normalize();
const PAINT_SIZE = 1024;
const PAINT_SPAN = 2.4;

function facetNormal(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize();
}

/** Builds a flat shaded mesh from a triangle list. `paint` is projected straight on from the front. */
export function solid(input: THREE.Vector3[], ramp: Ramp, paint?: THREE.Texture) {
  let volume = 0;
  for (let i = 0; i < input.length; i += 3) volume += input[i].dot(input[i + 1].clone().cross(input[i + 2]));
  const tris = [...input];
  if (volume < 0) for (let i = 0; i < tris.length; i += 3) [tris[i + 1], tris[i + 2]] = [tris[i + 2], tris[i + 1]];

  const [dark, mid, light] = ramp.map(hex => new THREE.Color(hex));
  const tones = [dark, dark.clone().lerp(mid, 0.45), mid, mid.clone().lerp(light, 0.45), light];
  const colours: number[] = [];
  const paintPositions: number[] = [];
  const paintUvs: number[] = [];
  for (let i = 0; i < tris.length; i += 3) {
    const corners = tris.slice(i, i + 3);
    const normal = facetNormal(corners[0], corners[1], corners[2]);
    const facing = normal.dot(LIGHT);
    const tone = tones[[-0.2, 0.18, 0.52, 0.8].filter(step => facing > step).length];
    for (const corner of corners) {
      colours.push(tone.r, tone.g, tone.b);
      if (paint && normal.z > 0.05) {
        paintPositions.push(corner.x, corner.y, corner.z);
        paintUvs.push(corner.x / PAINT_SPAN + 0.5, corner.y / PAINT_SPAN + 0.5);
      }
    }
  }

  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry().setFromPoints(tris);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  if (paint) {
    const overlay = new THREE.BufferGeometry();
    overlay.setAttribute('position', new THREE.Float32BufferAttribute(paintPositions, 3));
    overlay.setAttribute('uv', new THREE.Float32BufferAttribute(paintUvs, 2));
    group.add(new THREE.Mesh(overlay, new THREE.MeshBasicMaterial({
      map: paint, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    })));
  }
  return group;
}

/** Skins rings of equal point count, bottom to top, and caps both ends. */
export function loft(rings: THREE.Vector3[][]) {
  const tris: THREE.Vector3[] = [];
  const count = rings[0].length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i];
      tris.push(...((i + r) % 2 ? [a, b, c, a, c, d] : [a, b, d, b, c, d]));
    }
  }
  const cap = (ring: THREE.Vector3[], bottom: boolean) => {
    const middle = ring.reduce((sum, point) => sum.add(point), vec(0, 0, 0)).multiplyScalar(1 / count);
    ring.forEach((point, i) => {
      const next = ring[(i + 1) % count];
      tris.push(middle, ...(bottom ? [next, point] : [point, next]));
    });
  };
  cap(rings[0], true);
  cap(rings[rings.length - 1], false);
  return tris;
}

/** A level loop, mirrored left to right: front depth, [x, z] points down one side, back depth. */
export function ring(y: number, front: number, side: FlatPoint[], back: number) {
  return [
    vec(0, y, front),
    ...side.map(([x, z]) => vec(x, y, z)),
    vec(0, y, back),
    ...side.map(([x, z]) => vec(-x, y, z)).reverse(),
  ];
}

/** A pointed lock of hair: a diamond section swept along the points, ending in a tip. */
export function lock(points: LockPoint[], ramp: Ramp) {
  const path = points.map(([x, y, z]) => vec(x, y, z));
  const tip = path[path.length - 1];
  const rings = path.slice(0, -1).map((point, i) => {
    const along = path[i + 1].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const side = along.clone().cross(vec(point.x, point.y * 0.45, point.z).normalize()).normalize();
    const out = side.clone().cross(along).normalize();
    const width = points[i][3], thick = points[i][4] ?? width * 0.4;
    return [
      point.clone().addScaledVector(side, -width),
      point.clone().addScaledVector(out, thick),
      point.clone().addScaledVector(side, width),
      point.clone().addScaledVector(out, -thick * 0.6),
    ];
  });
  const tris: THREE.Vector3[] = [];
  const quad = [0, 1, 2, 3];
  for (let r = 0; r < rings.length - 1; r++) {
    for (const i of quad) {
      const j = (i + 1) % 4;
      tris.push(rings[r][i], rings[r][j], rings[r + 1][j], rings[r][i], rings[r + 1][j], rings[r + 1][i]);
    }
  }
  const start = rings[0], end = rings[rings.length - 1];
  for (const i of quad) tris.push(end[i], end[(i + 1) % 4], tip);
  tris.push(start[0], start[2], start[1], start[0], start[3], start[2]);
  return solid(tris, ramp);
}

/** Draws flat shapes, in head units, for `solid` to project onto a face. */
export function paintShapes(shapes: FlatPoint[][], colour: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PAINT_SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    const scale = PAINT_SIZE / PAINT_SPAN;
    context.setTransform(scale, 0, 0, -scale, PAINT_SIZE / 2, PAINT_SIZE / 2);
    context.fillStyle = colour;
    for (const shape of shapes) {
      context.beginPath();
      shape.forEach(([x, y]) => context.lineTo(x, y));
      context.closePath();
      context.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
