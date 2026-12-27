/**
 * Proof sheet timeline: pure functions from one number (q, the damped
 * section progress 0..1) to every transform and opacity on the stage.
 * Nothing here touches the DOM, so scrubbing backwards replays everything
 * in reverse and any q can be rendered deterministically (the dev hook and
 * the pitch-video render rely on that).
 */

export type Mode = "desk" | "mob";

/* ---------- easing and helpers ---------- */

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** map x from [a,b] to [0,1], clamped */
export const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** sine hump: 0 at t=0 and t=1, 1 at t=0.5 */
export const hump = (t: number) => Math.sin(Math.PI * clamp(t));
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Deterministic 0..1 hash, the same shape DepthDots uses for its field. */
export const hash01 = (i: number, j: number, seed: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
};

/** Per-print rotation from its commit hash, -2.2..2.2 deg. */
export function hashAngle(hash: string) {
  let h = 0;
  for (let i = 0; i < hash.length; i++) h = (h * 31 + hash.charCodeAt(i)) | 0;
  return (hash01(h & 1023, (h >> 10) & 1023, 3) * 2 - 1) * 2.2;
}

/* ---------- phase map ---------- */

export const PH = {
  darkEnd: 0.015,
  platesStart: 0.015,
  platesEnd: 0.72,
  fanStart: 0.72,
  fanEnd: 0.79,
  /** the contact sheet holds still to collapseStart; the pick loop draws in here */
  pick: [0.795, 0.812] as const,
  collapseStart: 0.815,
  collapseEnd: 0.87,
  /** mobile: the live print opens from 16:10 into the phone-shaped page */
  reveal: [0.866, 0.88] as const,
  panDown: [0.88, 0.91] as const,
  panUp: [0.925, 0.945] as const,
  /** the pencil "live" mark around the frame's corner */
  mark: [0.948, 0.962] as const,
  factsStart: 0.955,
  factsEnd: 0.985,
};

/* Base plate windows, in plate-local units (0..1 of a weight-1 plate).
   The print starts developing while the sheet is still landing. */
const LAY = 0.24;
const EXPOSE_END = [0.12, 0.08];
const DEVELOP_END = [0.62, 0.42];
const ANNOT_END = [1.0, 0.66];

export interface PlateIn {
  hash: string;
  stamp: string; // "02 Jul 14:26"
  weight: number; // 1, or more for plates that carry a pan
  panTo: number; // 0..1 of pan range, 0 when no pan
  /** live plate on phones pans its own phone-layout capture */
  panToMob?: number;
}

export interface Geo {
  vw: number;
  vh: number;
  mode: Mode;
  /** card layout width (px) */
  W: number;
  /** live card layout scale relative to W (its layout is W * liveScale) */
  liveScale: number;
  /** final live window width */
  T: number;
  /** final live window height (T/1.6 on desktop, phone-shaped on mobile) */
  liveH: number;
  /** final live window top */
  liveTop: number;
  /** final live window centre y (desktop) */
  liveCy: number;
  /** base card centre */
  cx: number;
  cy: number;
}

export function geometry(vw: number, vh: number): Geo {
  const mode: Mode = vw < 768 ? "mob" : "desk";
  if (mode === "mob") {
    const W = vw * 0.88;
    const T = vw * 0.8;
    // the live print ends as the real phone layout, 390:844, capped to the screen
    const liveH = Math.min((T * 844) / 390, vh * 0.72);
    const liveCy = vh * 0.47;
    return {
      vw, vh, mode, W,
      liveScale: T / (W * 0.91),
      T,
      liveH,
      liveTop: liveCy - liveH / 2,
      liveCy,
      cx: vw / 2,
      cy: vh * 0.46,
    };
  }
  const W = Math.min(vw * 0.56, 920, (vh - 250) / 0.70375);
  const T = Math.min(vw * 0.8, 1180, (vh - 210) * 1.6);
  const liveH = T / 1.6;
  return {
    vw, vh, mode, W,
    liveScale: T / (W * 0.91),
    T,
    liveH,
    liveTop: 64,
    liveCy: 64 + liveH / 2,
    cx: vw / 2 + vw * 0.085,
    cy: vh * 0.455,
  };
}

/* ---------- plate clock ---------- */

export interface Clock {
  /** plate index whose cycle q is in (clamped 0..n-1) */
  cur: number;
  /** each plate's local time in base units (can be <0 or >weight) */
  u: number[];
  /** lay progress (eased) of each plate */
  lay: number[];
}

export function clock(q: number, plates: PlateIn[]): Clock {
  const total = plates.reduce((a, p) => a + p.weight, 0);
  const per = (PH.platesEnd - PH.platesStart) / total;
  let start = PH.platesStart;
  const u: number[] = [];
  const lay: number[] = [];
  let cur = 0;
  plates.forEach((p, j) => {
    const local = (q - start) / per; // base units
    u.push(local);
    lay.push(easeInOutCubic(clamp(local / LAY)));
    if (local >= 0) cur = j;
    start += p.weight * per;
  });
  return { cur, u, lay };
}

export interface Windows {
  e1: number;
  e2: number;
  e3: number;
}
export const windows = (s: number): Windows => ({
  e1: lerp(EXPOSE_END[0], EXPOSE_END[1], s),
  e2: lerp(DEVELOP_END[0], DEVELOP_END[1], s),
  e3: lerp(ANNOT_END[0], ANNOT_END[1], s),
});

/* ---------- card pose ---------- */

export interface CardPose {
  visible: boolean;
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  s: number;
  op: number;
  dark: number;
  shadowOp: number;
  shadowS: number;
  toe: number; mid: number; full: number;
  /** 0..1 pan of the full-page frame (0 = fold) */
  pan: number;
  /** pan layer opacity */
  panOp: number;
  paper: number;
  /** annotation chars shown (0..len) */
  chars: number;
  annotOp: number;
  /** pan note opacity */
  noteOp: number;
}

const Z: CardPose = {
  visible: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, op: 0, dark: 0,
  shadowOp: 0, shadowS: 1, toe: 0, mid: 0, full: 0, pan: 0, panOp: 0, paper: 1,
  chars: 0, annotOp: 1, noteOp: 0,
};

const mixPose = (a: CardPose, b: CardPose, t: number): CardPose => ({
  ...b,
  visible: a.visible || b.visible,
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t),
  rx: lerp(a.rx, b.rx, t), ry: lerp(a.ry, b.ry, t), rz: lerp(a.rz, b.rz, t),
  s: lerp(a.s, b.s, t), op: lerp(a.op, b.op, t), dark: lerp(a.dark, b.dark, t),
  shadowOp: lerp(a.shadowOp, b.shadowOp, t), shadowS: lerp(a.shadowS, b.shadowS, t),
  pan: lerp(a.pan, b.pan, t), panOp: lerp(a.panOp, b.panOp, t),
  paper: lerp(a.paper, b.paper, t), annotOp: lerp(a.annotOp, b.annotOp, t),
  noteOp: lerp(a.noteOp, b.noteOp, t),
});

const ANNOT_LEN = 21; // "306adbf  02 Jul 14:26"

/** Develop + annotate state of plate j from its local time. */
function develop(u: number, w: Windows, mode: Mode) {
  const d = span(u, w.e1, w.e2);
  // a faint latent image is already on the sheet while it lands
  const on = u > 0 ? 1 : 0;
  let toe: number, mid: number, full: number;
  if (mode === "mob") {
    toe = on * lerp(0.15, 1, span(d, 0, 0.45));
    mid = 0;
    full = span(d, 0.45, 1);
    if (full >= 1) toe = 0;
  } else {
    toe = on * lerp(0.15, 1, span(d, 0, 0.35));
    mid = span(d, 0.35, 0.7);
    full = span(d, 0.7, 1);
    // the ladder frames are opaque, so only the top one needs to show
    if (mid >= 1) toe = 0;
    if (full >= 1) mid = 0;
  }
  const a = span(u, w.e2, w.e3);
  // snap to whole characters so it writes like a pencil, not a wipe
  const chars = Math.round(a * ANNOT_LEN);
  return { toe, mid, full, chars, d };
}

/** Pose of plate j during the stack phase (q < fanStart). */
function stackPose(j: number, c: Clock, plates: PlateIn[], g: Geo, w: Windows): CardPose {
  const u = c.u[j];
  if (u < 0) return Z;
  const p = plates[j];
  const { vw, vh, mode } = g;
  const layE = easeOutCubic(clamp(u / LAY));
  const rz0 = hashAngle(p.hash);
  // fresh sheet arrives from bottom right along a shallow arc
  const fromX = mode === "mob" ? vw * 0.5 : vw * 0.18;
  const fromY = vh * (mode === "mob" ? 0.55 : 0.38);
  let x = lerp(fromX, 0, layE);
  let y = lerp(fromY, 0, layE) - Math.sin(Math.PI * layE) * vh * 0.05;
  let z = lerp(120, 0, layE);
  const rz = lerp(7, rz0, layE);

  // stack tier = how far later sheets have laid on top of this one; each
  // step back leaves a band of the print below in view
  let tier = 0;
  for (let m = j + 1; m < plates.length; m++) tier += c.lay[m];
  const tiers = mode === "mob" ? 3 : 4;
  const tx = mode === "mob" ? -vw * 0.05 : -vw * 0.045;
  const ty = mode === "mob" ? -vh * 0.045 : -vh * 0.075;
  const tz = mode === "mob" ? -60 : -80;
  // the first step back is the big one (it uncovers the top band of the
  // print below); deeper steps close up so the stack stays on screen
  const step = 2 * (1 - Math.pow(0.5, tier));
  x += tx * step;
  y += ty * step;
  z += tz * tier;
  // the arc starts on screen, so the sheet fades in over its first stretch
  // instead of appearing in one frame
  const enter = smooth(clamp(u / (LAY * 0.4)));
  const op = (tier < tiers - 1 ? 1 : 1 - clamp(tier - (tiers - 1))) * enter;

  const dv = develop(u, w, mode);
  // pan beat (plates with weight > 1): down after annotating, back up as it's covered
  let pan = 0;
  let panOp = 0;
  let noteOp = 0;
  if (p.panTo > 0) {
    const down = smooth(span(u, 1.04, p.weight - 0.08));
    pan = p.panTo * down * (1 - smooth(clamp(tier * 1.4)));
    panOp = u >= 1 ? 1 : 0;
    noteOp = span(u, 1.0, 1.1) * (1 - clamp(tier * 2));
  }

  return {
    visible: op > 0.001,
    x, y, z,
    rx: mode === "mob" ? 0 : 9,
    ry: 0,
    rz,
    s: 1,
    op,
    // sheets underneath stay warm prints, not grey slabs
    dark: Math.min(0.1 * tier, 0.35),
    shadowOp: lerp(0.25, 0.55, layE),
    shadowS: lerp(1.08, 1, layE),
    toe: dv.toe, mid: dv.mid, full: dv.full,
    pan, panOp,
    paper: 1,
    chars: dv.chars,
    annotOp: 1,
    noteOp,
  };
}

/**
 * Contact-sheet slot for print k: desktop lays the prints out 4 by 2,
 * phones 2 by 4. Offsets are from the base card centre.
 */
export function gridSlot(k: number, n: number, g: Geo) {
  if (g.mode === "mob") {
    const rows = Math.ceil(n / 2);
    const col = k % 2;
    const row = Math.floor(k / 2);
    return {
      x: (col - 0.5) * g.W * 0.47 + (g.vw / 2 - g.cx),
      y: (row - (rows - 1) / 2) * g.W * 0.36 + (g.vh * 0.46 - g.cy),
      s: 0.4,
    };
  }
  const cols = Math.ceil(n / 2);
  const col = k % cols;
  const row = Math.floor(k / cols);
  return {
    x: (col - (cols - 1) / 2) * g.W * 0.4 + (g.vw / 2 - g.cx),
    y: (row - 0.5) * g.W * 0.31 - g.vh * 0.04,
    s: 0.34,
  };
}

/** Contact-sheet pose for plate k: every print laid flat, side by side. */
function fanPose(k: number, n: number, plates: PlateIn[], g: Geo): CardPose {
  const slot = gridSlot(k, n, g);
  return {
    ...Z, visible: true, op: 1, toe: 0, mid: 0, full: 1, chars: ANNOT_LEN,
    shadowOp: 0.5, shadowS: 1, paper: 1, annotOp: 1,
    x: slot.x, y: slot.y, z: 0, rx: 0, ry: 0,
    rz: hashAngle(plates[k].hash) * 0.35,
    s: slot.s,
    dark: 0,
  };
}

/** The live card's final pose: flat, centred, window at target size. */
function livePose(g: Geo): CardPose {
  // live card layout is W*liveScale wide; at s=1 its window is T wide.
  // the 16:10 window centre sits 0.0225 * cardWidth above the card centre;
  // on phones the rest of the phone-shaped window hangs below it.
  const Wl = g.W * g.liveScale;
  const winCy = g.liveTop + g.T / 1.6 / 2;
  return {
    ...Z, visible: true, op: 1, full: 1, chars: ANNOT_LEN, shadowOp: 0, shadowS: 1,
    x: g.vw / 2 - g.cx,
    y: winCy + 0.0225 * Wl - g.cy,
    z: 0, rx: 0, ry: 0, rz: 0, s: g.liveScale, paper: 0, annotOp: 0,
  };
}

export interface Scene {
  cards: CardPose[];
  sky: number;
  scrim: number;
  horizon: number;
  lamp: number;
  lampS: number;
  underglow: number;
  reflect: number;
  rail: number;
  /** label states: [violet amount, white amount] per plate */
  labels: { op: number; dev: number }[];
  /** odometer source: plate index a -> b, t */
  odo: { a: number; b: number; t: number };
  plate: number;
  /** ruler playhead: plate index a -> b, t (eased) */
  ruler: { a: number; b: number; t: number; op: number };
  gapNote: { op: number; plate: number };
  /** contact-sheet labels under each print */
  gridLabels: number;
  /** pencil loop around the picked print: draw 0..1, opacity */
  pick: { draw: number; op: number };
  /** mobile: how far the live window has opened to the phone shape (1 on desktop) */
  reveal: number;
  liveChrome: number;
  /** pencil "live" mark draw 0..1 */
  mark: number;
  facts: number;
  axis: number;
  /** pan note on the live frame */
  liveNote: number;
}

/**
 * Whole-stage state at q. `s` is the flick factor 0..1 (fast scroll shortens
 * expose and develop). `sky` is computed by the caller from the section's
 * position, not from q, so it is passed through.
 */
export function scene(q: number, s: number, plates: PlateIn[], g: Geo): Scene {
  const n = plates.length;
  const c = clock(q, plates);
  const w = windows(s);
  const mob = g.mode === "mob";

  /* cards */
  const fanT = (k: number) => {
    const lagged = q - PH.fanStart - (n - 1 - k) * 0.007;
    return easeInOutCubic(clamp(lagged / (PH.fanEnd - PH.fanStart - (n - 1) * 0.007)));
  };
  const cards: CardPose[] = [];
  for (let k = 0; k < n; k++) {
    let pose = stackPose(k, c, plates, g, w);
    if (q > PH.fanStart) {
      const ft = fanT(k);
      const slot = fanPose(k, n, plates, g);
      if (mob && k < n - 1) {
        // phones: the stack sheets fade where they are, then each print
        // fades in at its own slot, so no half-dark sheet drifts across
        pose = ft < 0.35 ? { ...pose, op: pose.op * (1 - ft / 0.35) } : { ...slot, op: span(ft, 0.4, 1) };
      } else {
        // returning prints come back from where the stack left them
        pose = mixPose(pose, slot, ft);
      }
      pose.visible = pose.op > 0.001;
    }
    cards.push(pose);
  }
  const growT = easeInOutCubic(span(q, PH.collapseStart + 0.005, PH.collapseEnd));
  if (q > PH.collapseStart) {
    // the circled print grows; the other seven slide down and fade
    for (let k = 0; k < n - 1; k++) {
      const a = PH.collapseStart + k * 0.002;
      const ct = easeInOutCubic(span(q, a, a + 0.018));
      const p = fanPose(k, n, plates, g);
      p.y += g.vh * 0.14 * ct;
      p.op = 1 - ct;
      p.shadowOp *= p.op;
      p.visible = p.op > 0.001;
      cards[k] = p;
    }
    const liveNow = mixPose(fanPose(n - 1, n, plates, g), livePose(g), growT);
    liveNow.paper = 1 - span(growT, 0.45, 0.85);
    liveNow.annotOp = 1 - span(growT, 0.2, 0.5);
    liveNow.shadowOp = lerp(0.5, 0, span(growT, 0.3, 0.9));
    cards[n - 1] = liveNow;
  }
  // live pan: down to the shop's own photos, hold, back up to the hero
  if (q > PH.panDown[0]) {
    const lp = mob && plates[n - 1].panToMob !== undefined ? plates[n - 1].panToMob! : plates[n - 1].panTo;
    const pan = lp * (smooth(span(q, PH.panDown[0], PH.panDown[1])) - smooth(span(q, PH.panUp[0], PH.panUp[1])));
    cards[n - 1].pan = pan;
    cards[n - 1].panOp = 1;
  }

  /* light */
  const dark = span(q, 0, PH.darkEnd);
  const collapse = span(q, PH.collapseStart + 0.005, PH.collapseEnd);
  // The page under the stage is the site's white, so the scrim IS the
  // darkroom: it comes almost fully in and lifts again as the section
  // collapses, which is the lights going down and back up.
  const scrim = 0.96 * dark * (1 - collapse);
  // the darkroom lamp swells while each sheet lands and starts to develop
  let lamp = 0.06 * dark;
  for (let j = 0; j < n; j++) {
    const u = c.u[j];
    if (u > 0 && u < w.e2) lamp += 0.26 * hump(span(u, 0.02, w.e1 + 0.2));
  }
  const fan = span(q, PH.fanStart, PH.fanEnd);
  lamp = lerp(lamp, 0.05, fan) * (1 - collapse);
  let horizon = q < PH.collapseStart ? lerp(0.1, 0.04, dark) : lerp(0.04, 0.22, collapse);
  // after the facts the lift eases back to the sky's own 0.10, so the section unpins with no seam
  horizon = lerp(horizon, 0.1, span(q, PH.factsEnd, 1));

  /* labels */
  const labels = plates.map((_, j) => {
    const dv = span(c.u[j], w.e1, w.e2);
    const next = j + 1 < n ? c.lay[j + 1] : 0;
    const out = clamp(next * 2.5);
    const fanOut = span(q, PH.fanStart, PH.fanStart + 0.02);
    const visible = c.u[j] >= w.e1 ? 1 : 0;
    return { op: visible * (1 - out) * (1 - fanOut) * clamp(dv * 3), dev: dv };
  });

  /* odometer + ruler: from previous plate to current over current's lay */
  const cur = c.cur;
  const odo = { a: Math.max(0, cur - 1), b: cur, t: cur === 0 ? 1 : c.lay[cur] };
  if (q < PH.platesStart) odo.t = 1;
  // the rail steps back while the prints lay out under it
  const rail = 1 - span(q, PH.fanStart, PH.fanStart + 0.03);
  const ruler = { ...odo, op: 1 - span(q, PH.collapseStart, PH.collapseStart + 0.02) };

  const gapOp = cur > 0 ? hump(span(c.u[cur], 0, LAY + 0.06)) : 0;
  const collapseOut = 1 - span(q, PH.collapseStart, PH.collapseStart + 0.012);

  return {
    cards,
    sky: 1,
    scrim,
    horizon,
    lamp,
    lampS: lerp(1, 1.6, fan),
    underglow: lerp(0.06, 0.14, clamp((cur + c.lay[cur]) / (n - 1))) * (1 - span(q, PH.fanStart, PH.fanEnd)) * dark,
    // on phones the reflection waits until the window has opened to its full height
    reflect: span(growT, 0.3, 1) * 0.3 * (mob ? smooth(span(q, PH.reveal[0] + 0.008, PH.reveal[1] + 0.004)) : 1),
    rail,
    labels,
    odo,
    plate: cur,
    ruler,
    gapNote: { op: gapOp, plate: cur },
    gridLabels: span(q, PH.fanEnd - 0.012, PH.fanEnd) * collapseOut,
    pick: { draw: span(q, PH.pick[0], PH.pick[1]), op: (q > PH.pick[0] ? 1 : 0) * collapseOut },
    reveal: mob ? smooth(span(q, PH.reveal[0], PH.reveal[1])) : 1,
    liveChrome: span(growT, 0.7, 1),
    mark: span(q, PH.mark[0], PH.mark[1]),
    facts: span(q, PH.factsStart, PH.factsEnd),
    axis: fan * ruler.op,
    liveNote: hump(span(q, PH.panDown[0] + 0.015, PH.panUp[0] + 0.005)),
  };
}

/* ---------- odometer ---------- */

/**
 * Reel position for digit k (0 = units) of a continuous value v, with
 * carries: a higher digit only turns while every lower digit is rolling
 * from 9 to 0. Returns 0..10 (10 shows the wrap-around 0).
 */
export function reel(v: number, k: number) {
  const unit = Math.pow(10, k);
  const whole = Math.floor(v / unit);
  const base = whole % 10;
  if (k === 0) return v - Math.floor(v / 10) * 10;
  const lower = v - whole * unit; // 0..unit
  const carry = Math.max(0, lower - (unit - 1));
  return base + carry;
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface When {
  day: number;
  month: number; // 0..11
  hour: number;
  minute: number;
  commit: number;
}

export function whenOf(iso: string, commit: number): When {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return { day: 1, month: 0, hour: 0, minute: 0, commit };
  return { day: +m[3], month: +m[2] - 1, hour: +m[4], minute: +m[5], commit };
}

/** Days between two ISO dates, floored. */
export function gapDays(a: string, b: string) {
  return Math.floor((Date.parse(b) - Date.parse(a)) / 86400000);
}
