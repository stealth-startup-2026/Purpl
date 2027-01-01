import * as THREE from 'three';
import type { Kind } from '@/components/enquiry/b2/sentence';

/* What every small part of the clay is made of, shared by clayProps.ts and the parts fetched after it. */

export interface PropsFrame {
  delta: number;
  /** How far a finger is pushed in, from 0 to about 1. */
  pushed: number;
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
  /** Where the picture on the clay lies, from the middle of it to the front. */
  front: number;
}
/** What a part that opens out of the clay changes in how the clay is held. All of it is 0 while it is shut. */
export interface Stage {
  /** How far the clay is held in the part's own way. */
  posed: number;
  /** It turns about this place, and not about the middle of the clay. */
  pivot: THREE.Vector3;
  /** How far the body gives as something lands. */
  dip: number;
  /** The part has the picture, so the clay must not show it too. */
  lent: boolean;
}
export interface Part {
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
  /** A tap that was not on something to take hold of. True if it did something, and is not meant for the next word. */
  tap?(ray: THREE.Ray): boolean;
  /** How long it takes to go away now, in seconds, if not the usual time. */
  readonly leave?: number;
  readonly stage?: Stage;
  dispose(): void;
}
export interface Scenery {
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

/** The clay's own grain, for parts moulded from it. */
export const GRAIN_GLSL = `
  vec3 grainCell = floor(vClayPosition * 460.0);
  float clayGrain = fract(sin(dot(grainCell, vec3(12.9898, 78.233, 45.164))) * 43758.5453) - 0.5;
  diffuseColor.rgb = diffuseColor.rgb * (1.0 + clayGrain * 0.44) + clayGrain * 0.05 * normalize(diffuseColor.rgb + 0.0001);
`;

/** A small moulded slab with round corners and a soft front edge. Its middle is the middle of its front. */
export function pad(width: number, height: number, corner: number, thick: number, bevel: number) {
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
