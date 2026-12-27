import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { lock, loft, paintShapes, ring, solid, vec, type FlatPoint, type LockPoint, type Point, type Ramp } from './headKit';

/**
 * The team as low poly busts, cut by hand from photos. Units are roughly one
 * head width across, y up, facing +z.
 */
const HAIR: Ramp = ['#07060c', '#15141d', '#34334a'];
const SHIRT: Ramp = ['#0b0a12', '#1d1b27', '#3d3a4e'];
const PURPLE: Ramp = ['#3b1591', '#6d2fe6', '#9b69ff'];
const FEATURES = '#140f1c';

const flip = (points: LockPoint[]): LockPoint[] => points.map(([x, ...rest]) => [-x, ...rest]);
const both = (list: LockPoint[][]) => list.flatMap(points => [points, flip(points)]);
const locks = (group: THREE.Group, list: LockPoint[][]) => list.forEach(points => group.add(lock(points, HAIR)));

function hull(points: Point[], ramp: Ramp) {
  const geometry = new ConvexGeometry(points.map(([x, y, z]) => vec(x, y, z)));
  const position = geometry.attributes.position;
  const tris = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  geometry.dispose();
  return solid(tris, ramp);
}

type HeadShape = {
  w: number;
  cheek: number;
  jaw: number;
  jawY: number;
  chin: number;
  chinY: number;
  nose: number;
  noseW: number;
  bridge: number;
  /** Tucks the crown in under a cap or short hair. */
  top?: number;
  /** Drifts the chin to one side, and pushes it forward. */
  lean?: number;
  jut?: number;
  /** How far forward the jaw corner sits. */
  corner?: number;
};

/** One face: brow, socket, nose, cheekbone and jaw, where every plane is a real facet. */
function head(shape: HeadShape, skin: Ramp, paint: THREE.Texture) {
  const { w, cheek, jaw, jawY, chin, chinY, nose, noseW, bridge, top = 1, lean = 0, jut = 0, corner = 0.06 } = shape;
  const forehead: Point = [0, 0.74, 0.62 * top],
    glabella: Point = [0, 0.24, 0.75],
    noseBridge: Point = [0, 0.06, 0.79 + 0.05 * bridge];
  const noseTip: Point = [0, -0.2, 0.8 + 0.15 * nose],
    noseBase: Point = [0, -0.27, 0.78],
    lip: Point = [0, -0.49, 0.8];
  const chinFront: Point = [0, chinY, 0.74 + jut],
    chinUnder: Point = [0, chinY + 0.06, 0.1];
  const foreheadSide: Point = [0.5 * w * top, 0.74, 0.44 * top],
    browOuter: Point = [0.52 * w, 0.27, 0.6];
  const temple: Point = [0.7 * w, 0.25, 0.12],
    templeTop: Point = [0.62 * w * top, 0.74, 0.02];
  const eyeInner: Point = [0.13, 0.05, 0.64],
    noseWing: Point = [0.135 * noseW, -0.26, 0.74];
  const cheekbone: Point = [0.58 * cheek, -0.14, 0.56],
    cheekSide: Point = [0.72 * w, -0.14, 0.05],
    mouthCorner: Point = [0.25, -0.5, 0.68];
  const chinSide: Point = [0.22 * chin, chinY + 0.03, 0.64 + jut],
    jawCorner: Point = [0.62 * jaw, jawY, corner],
    jawUnder: Point = [0.36 * jaw, chinY + 0.16, 0.02];
  const backTemple: Point = [0.42, 0.25, -0.5],
    backCheek: Point = [0.42, -0.14, -0.5],
    backJaw: Point = [0.36, jawY, -0.42];
  const backTop: Point = [0.4, 0.7, -0.4],
    nape: Point = [0, jawY, -0.45],
    backMiddle: Point = [0, -0.14, -0.5];
  const half: Point[] = [
    // forehead and temple
    forehead,
    glabella,
    browOuter,
    forehead,
    browOuter,
    foreheadSide,
    foreheadSide,
    browOuter,
    temple,
    foreheadSide,
    temple,
    templeTop,
    // eye socket
    glabella,
    eyeInner,
    browOuter,
    eyeInner,
    cheekbone,
    browOuter,
    browOuter,
    cheekbone,
    temple,
    temple,
    cheekbone,
    cheekSide,
    // nose
    glabella,
    noseBridge,
    eyeInner,
    noseBridge,
    noseTip,
    eyeInner,
    eyeInner,
    noseTip,
    noseWing,
    noseTip,
    noseBase,
    noseWing,
    // cheek, jaw and chin
    eyeInner,
    noseWing,
    cheekbone,
    noseWing,
    mouthCorner,
    cheekbone,
    noseWing,
    noseBase,
    lip,
    noseWing,
    lip,
    mouthCorner,
    cheekbone,
    mouthCorner,
    jawCorner,
    cheekbone,
    jawCorner,
    cheekSide,
    mouthCorner,
    chinSide,
    jawCorner,
    lip,
    chinFront,
    chinSide,
    lip,
    chinSide,
    mouthCorner,
    // under the jaw
    chinFront,
    chinUnder,
    chinSide,
    chinSide,
    chinUnder,
    jawUnder,
    chinSide,
    jawUnder,
    jawCorner,
    jawUnder,
    jawCorner,
    backJaw,
    chinUnder,
    jawUnder,
    backJaw,
    chinUnder,
    backJaw,
    nape,
    // side and back
    templeTop,
    temple,
    backTemple,
    templeTop,
    backTemple,
    backTop,
    temple,
    cheekSide,
    backCheek,
    temple,
    backCheek,
    backTemple,
    cheekSide,
    jawCorner,
    backJaw,
    cheekSide,
    backJaw,
    backCheek,
    backCheek,
    backJaw,
    nape,
    backCheek,
    nape,
    backMiddle,
  ];
  const place = ([x, y, z]: Point, side: number) => {
    const drop = THREE.MathUtils.clamp((-0.3 - y) / (-0.3 - chinY), 0, 1);
    return vec(x * side + lean * drop * (z > 0.3 ? 1 : 0.3), y, z);
  };
  const tris: THREE.Vector3[] = [];
  const centre = vec(0, -0.15, 0);
  for (const side of [1, -1]) {
    for (let i = 0; i < half.length; i += 3) {
      const [a, b, c] = [place(half[i], side), place(half[i + 1], side), place(half[i + 2], side)];
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      const outward = a
        .clone()
        .add(b)
        .add(c)
        .multiplyScalar(1 / 3)
        .sub(centre);
      tris.push(a, ...(normal.dot(outward) < 0 ? [c, b] : [b, c]));
    }
  }
  return solid(tris, skin, paint);
}

/** A ten sided round, optionally wider than tall and tipped. */
function round(x: number, y: number, rx: number, ry: number, tip = 0): FlatPoint[] {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = ((i + 0.5) / 10) * Math.PI * 2;
    const u = Math.cos(angle) * rx,
      v = Math.sin(angle) * ry;
    return [x + u - v * tip * 0.3, y + v + u * tip];
  });
}

/** Eyes and brows are single flat shapes. `browLift` raises the brow on the +x side. */
function face({ eye, brow, browLift = 0 }: { eye: FlatPoint[]; brow: FlatPoint[]; browLift?: number }) {
  const mirror = (shape: FlatPoint[]) => shape.map(([x, y]): FlatPoint => [-x, y]);
  return paintShapes([eye, mirror(eye), brow.map(([x, y]): FlatPoint => [x, y + browLift]), mirror(brow)], FEATURES);
}

function ear(side: number, skin: Ramp) {
  const place = (points: Point[]) => points.map(([x, y, z]) => vec((x + 0.68) * side, y - 0.12, z - 0.04));
  return solid(
    loft([
      place([
        [0, -0.24, 0.06],
        [0.05, -0.24, -0.02],
        [0, -0.24, -0.1],
      ]),
      place([
        [0, 0.14, 0.08],
        [0.14, 0.16, -0.1],
        [0, 0.14, -0.16],
      ]),
    ]),
    skin,
  );
}

/** Neck and plain black shirt. */
function bust(skin: Ramp, neck: number) {
  const group = new THREE.Group();
  const neckRing = (y: number, radius: number, z: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const angle = ((i + 0.5) / 6) * Math.PI * 2;
      return vec(Math.sin(angle) * radius, y, Math.cos(angle) * radius + z);
    });
  const slab = (y: number, x: number, z: number) => [
    vec(-x * 0.42, y, z - 0.12),
    vec(x * 0.42, y, z - 0.12),
    vec(x, y, -0.12),
    vec(x * 0.5, y, -z - 0.12),
    vec(-x * 0.5, y, -z - 0.12),
    vec(-x, y, -0.12),
  ];
  const collar = neck / 0.38;
  group.add(solid(loft([neckRing(-1.65, neck * 1.02, -0.16), neckRing(-0.32, neck * 0.95, -0.12)]), [skin[0], skin[0], skin[1]]));
  group.add(solid(loft([slab(-2.05, 1.123, 0.46), slab(-1.64, 1.248, 0.44), slab(-1.26, 0.42 * collar, 0.4 * collar)]), SHIRT));
  return group;
}

export function jaden() {
  const g = new THREE.Group();
  const skin: Ramp = ['#bd8070', '#e9b99c', '#ffe0c4'];
  g.add(
    head(
      { w: 1.0, cheek: 1.05, jaw: 1.08, jawY: -0.58, chin: 1.3, chinY: -0.99, nose: 1.3, noseW: 1.15, bridge: 1.4 },
      skin,
      face({
        eye: [
          [0.18, -0.045],
          [0.215, 0.03],
          [0.29, 0.09],
          [0.39, 0.105],
          [0.48, 0.07],
          [0.54, 0.01],
          [0.48, -0.05],
          [0.39, -0.085],
          [0.28, -0.085],
        ],
        brow: [
          [0.14, 0.185],
          [0.4, 0.24],
          [0.6, 0.205],
          [0.4, 0.198],
          [0.14, 0.145],
        ],
      }),
    ),
    ear(1, skin),
    ear(-1, skin),
  );
  // a full, rounded mop: widest above the ears, domed on top, tucked in at the nape
  g.add(
    solid(
      loft([
        ring(
          -0.5,
          -0.35,
          [
            [0.42, -0.33],
            [0.4, -0.42],
            [0.28, -0.53],
          ],
          -0.57,
        ),
        ring(
          0.05,
          0,
          [
            [0.72, -0.1],
            [0.76, -0.42],
            [0.46, -0.76],
          ],
          -0.86,
        ),
        ring(
          0.56,
          0.66,
          [
            [0.75, 0.53],
            [0.94, -0.18],
            [0.61, -0.81],
          ],
          -0.99,
        ),
        ring(
          0.96,
          0.58,
          [
            [0.65, 0.42],
            [0.8, -0.2],
            [0.51, -0.7],
          ],
          -0.87,
        ),
        ring(
          1.24,
          0.2,
          [
            [0.3, 0.13],
            [0.38, -0.18],
            [0.25, -0.42],
          ],
          -0.5,
        ),
      ]),
      HAIR,
    ),
  );
  locks(g, [
    // four big clumps, swept to one side and resting on the brows
    [
      [0.12, 1.14, 0.4, 0.26],
      [-0.26, 0.74, 0.84, 0.28],
      [-0.5, 0.34, 0.8, 0.21],
      [-0.6, 0.08, 0.7],
    ],
    [
      [0.2, 1.14, 0.42, 0.24],
      [0.08, 0.7, 0.9, 0.25],
      [-0.1, 0.36, 0.92, 0.2],
      [-0.24, 0.14, 0.86],
    ],
    [
      [0.32, 1.12, 0.36, 0.24],
      [0.42, 0.68, 0.8, 0.25],
      [0.34, 0.36, 0.86, 0.2],
      [0.2, 0.17, 0.86],
    ],
    [
      [0.46, 1.06, 0.22, 0.24],
      [0.7, 0.62, 0.55, 0.26],
      [0.66, 0.28, 0.66, 0.21],
      [0.56, 0.09, 0.72],
    ],
    ...both([
      [
        [0.54, 0.94, 0, 0.26],
        [0.78, 0.5, 0.12, 0.3],
        [0.78, 0.08, 0.14, 0.23],
        [0.71, -0.24, 0.24],
      ],
    ]),
  ]);
  g.add(bust(skin, 0.38));
  return g;
}
export function violet() {
  const g = new THREE.Group();
  const skin: Ramp = ['#8f5844', '#cf9470', '#f3c49b'];
  g.add(
    head(
      { w: 1, cheek: 1.0, jaw: 1.02, jawY: -0.56, chin: 1.1, chinY: -0.98, nose: 0.4, top: 0.78, noseW: 1.2, bridge: 0.2 },
      skin,
      face({
        eye: round(0.34, 0.0, 0.128, 0.122),
        brow: [
          [0.13, 0.2],
          [0.38, 0.255],
          [0.56, 0.19],
          [0.4, 0.185],
          [0.13, 0.135],
        ],
      }),
    ),
    ear(1, skin),
    ear(-1, skin),
  );
  g.add(
    solid(
      loft([
        ring(
          -0.42,
          -0.34,
          [
            [0.4, -0.34],
            [0.36, -0.46],
          ],
          -0.58,
        ),
        ring(
          -0.02,
          -0.12,
          [
            [0.71, -0.16],
            [0.62, -0.52],
          ],
          -0.72,
        ),
        ring(
          0.27,
          -0.1,
          [
            [0.71, -0.14],
            [0.62, -0.52],
          ],
          -0.72,
        ),
        ring(
          0.42,
          -0.1,
          [
            [0.5, -0.1],
            [0.45, -0.4],
          ],
          -0.5,
        ),
      ]),
      HAIR,
    ),
  );
  for (const s of [-1, 1])
    g.add(
      hull(
        [
          [0.5, 0.4, 0.3],
          [0.5, 0.4, -0.2],
          [0.72, 0.28, 0.24],
          [0.735, 0.28, -0.2],
          [0.72, 0.16, 0.2],
          [0.735, 0.12, -0.2],
          [0.71, -0.06, 0.12],
          [0.6, 0.1, 0.1],
        ].map(([x, y, z]): Point => [x * s, y, z]),
        HAIR,
      ),
    ); // sideburns
  locks(g, [
    [
      [-0.34, 0.42, 0.66, 0.17, 0.05],
      [-0.4, 0.29, 0.71, 0.15, 0.05],
      [-0.5, 0.13, 0.66],
    ],
    [
      [-0.1, 0.42, 0.73, 0.17, 0.05],
      [-0.15, 0.29, 0.785, 0.15, 0.05],
      [-0.26, 0.15, 0.76],
    ],
    [
      [0.15, 0.42, 0.72, 0.17, 0.05],
      [0.11, 0.29, 0.785, 0.15, 0.05],
      [0.0, 0.16, 0.79],
    ],
    [
      [0.38, 0.42, 0.64, 0.17, 0.05],
      [0.36, 0.29, 0.71, 0.15, 0.05],
      [0.26, 0.17, 0.74],
    ],
  ]);
  g.add(
    hull(
      [
        [0, 0.02, 0.8],
        [0.05, -0.07, 0.8],
        [-0.05, -0.07, 0.8],
        [0.055, -0.1, 0.9],
        [-0.055, -0.1, 0.9],
        [0.1, -0.17, 0.9],
        [-0.1, -0.17, 0.9],
        [0.055, -0.235, 0.9],
        [-0.055, -0.235, 0.9],
        [0.165, -0.19, 0.77],
        [-0.165, -0.19, 0.77],
        [0.13, -0.26, 0.77],
        [-0.13, -0.26, 0.77],
      ],
      skin,
    ),
  );
  const cap = new THREE.Group(); // plain baseball cap
  // structured front, rounded crown, pulled in at the back
  cap.add(
    solid(
      loft([
        ring(
          0.27,
          0.87,
          [
            [0.5, 0.75],
            [0.8, 0.12],
            [0.6, -0.62],
          ],
          -0.83,
        ),
        ring(
          0.62,
          0.86,
          [
            [0.46, 0.74],
            [0.78, 0.1],
            [0.58, -0.61],
          ],
          -0.82,
        ),
        ring(
          0.93,
          0.68,
          [
            [0.35, 0.57],
            [0.62, 0.04],
            [0.46, -0.51],
          ],
          -0.68,
        ),
        ring(
          1.13,
          0.3,
          [
            [0.17, 0.25],
            [0.31, -0.04],
            [0.23, -0.3],
          ],
          -0.39,
        ),
      ]),
      PURPLE,
    ),
  );
  const button = solid(
    loft(
      [1.12, 1.19].map(y =>
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return vec(Math.sin(a) * 0.06, y, Math.cos(a) * 0.06 - 0.04);
        }),
      ),
    ),
    PURPLE,
  );
  cap.add(button);
  // long brim, arched across its width
  const cols = [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map(k => {
    const x = k * 0.68,
      d = 0.335 - 0.1 * k * k,
      z0 = 0.8 - 0.46 * k * k,
      z1 = 0.74 + 0.72 * Math.sqrt(Math.max(0, 1 - k * k * 0.86)),
      o = k * 0.68;
    return [vec(x, d + 0.035, z0), vec(o, d - 0.05, z1), vec(o, d - 0.11, z1), vec(x, d - 0.025, z0)];
  });
  cap.add(solid(loft(cols), ['#260c66', '#5f25d4', '#8a55f5']));
  cap.rotation.x = -0.07;
  cap.position.y = 0.045;
  g.add(cap);
  g.add(bust(skin, 0.38));
  return g;
}
export function kevin() {
  const g = new THREE.Group();
  const skin: Ramp = ['#b87862', '#ecb394', '#ffdcc0'];
  g.add(
    head(
      {
        w: 1.02,
        cheek: 1.09,
        jaw: 1.13,
        jawY: -0.64,
        chin: 1.2,
        chinY: -0.95,
        lean: 0.07,
        jut: 0.03,
        corner: 0.17,
        nose: 0.85,
        top: 0.86,
        noseW: 1.4,
        bridge: 0.2,
      },
      skin,
      face({
        eye: round(0.35, -0.005, 0.135, 0.098, 0.05),
        brow: [
          [0.13, 0.15],
          [0.4, 0.235],
          [0.6, 0.17],
          [0.42, 0.15],
          [0.13, 0.075],
        ],
        browLift: 0.02,
      }),
    ),
    ear(1, skin),
    ear(-1, skin),
  );
  g.add(
    solid(
      loft([
        ring(
          -0.46,
          -0.35,
          [
            [0.42, -0.34],
            [0.36, -0.46],
          ],
          -0.58,
        ),
        ring(
          0.0,
          -0.05,
          [
            [0.71, -0.14],
            [0.68, -0.5],
          ],
          -0.82,
        ),
        ring(
          0.66,
          0.7,
          [
            [0.7, 0.42],
            [0.8, -0.35],
          ],
          -0.9,
        ),
        ring(
          1.28,
          0.2,
          [
            [0.34, 0.12],
            [0.4, -0.25],
          ],
          -0.55,
        ),
      ]),
      HAIR,
    ),
  );
  // loose waves: each lock swings one way then back; the fringe stops above the brows
  locks(g, [
    [
      [0.32, 1.26, 0.25, 0.24],
      [0.62, 0.98, 0.56, 0.27],
      [0.56, 0.7, 0.72, 0.23],
      [0.7, 0.5, 0.62, 0.17],
      [0.58, 0.34, 0.68],
    ],
    [
      [0.1, 1.3, 0.35, 0.24],
      [-0.26, 1.04, 0.72, 0.28],
      [-0.32, 0.74, 0.87, 0.25],
      [-0.55, 0.55, 0.78, 0.19],
      [-0.55, 0.34, 0.74],
    ],
    [
      [0.24, 1.3, 0.38, 0.22],
      [0.38, 1.04, 0.76, 0.26],
      [0.26, 0.74, 0.9, 0.23],
      [0.36, 0.54, 0.85, 0.16],
      [0.2, 0.38, 0.84],
    ],
    [
      [0.16, 1.3, 0.4, 0.22],
      [0.04, 1.04, 0.82, 0.26],
      [-0.12, 0.74, 0.94, 0.23],
      [-0.05, 0.54, 0.92, 0.16],
      [-0.24, 0.36, 0.85],
    ],
    ...both([
      [
        [0.45, 1.08, 0.05, 0.26],
        [0.74, 0.78, 0.12, 0.28],
        [0.7, 0.46, 0.16, 0.25],
        [0.76, 0.24, 0.13, 0.18],
        [0.69, 0.03, 0.2],
      ],
      [
        [0.02, 1.2, -0.02, 0.28],
        [0.38, 1.2, -0.06, 0.27],
        [0.64, 0.96, -0.12, 0.25],
        [0.8, 0.8, -0.16, 0.19],
        [0.84, 0.56, -0.18],
      ],
      [
        [0.02, 1.14, -0.32, 0.28],
        [0.36, 1.08, -0.44, 0.28],
        [0.58, 0.78, -0.52, 0.26],
        [0.7, 0.56, -0.56, 0.2],
        [0.68, 0.26, -0.56],
      ],
      [
        [0.3, 0.7, -0.7, 0.28],
        [0.46, 0.4, -0.74, 0.27],
        [0.36, 0.08, -0.7, 0.24],
        [0.44, -0.18, -0.58, 0.17],
        [0.34, -0.42, -0.5],
      ],
    ]),
    [
      [0, 1.0, -0.62, 0.28],
      [0.1, 0.62, -0.82, 0.28],
      [-0.06, 0.22, -0.82, 0.26],
      [0.06, -0.14, -0.7, 0.2],
      [-0.02, -0.46, -0.54],
    ],
    [
      [-0.02, 1.2, 0.12, 0.26],
      [-0.12, 1.33, -0.06, 0.24],
      [-0.3, 1.27, -0.28, 0.17],
      [-0.4, 1.1, -0.42],
    ],
  ]);
  g.add(bust(skin, 0.435));
  return g;
}
