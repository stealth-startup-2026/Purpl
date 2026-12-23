"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import type { BuildHistory } from "./types";
import { ContactSheet, LOOP_D, MARK_D } from "./ContactSheet";
import { Rulers, timeFrac, commitFrac } from "./Rulers";
import {
  MONTHS,
  PH,
  clamp,
  easeOutCubic,
  geometry,
  gapDays,
  gridSlot,
  lerp,
  reel,
  scene,
  smooth,
  span,
  whenOf,
  type Geo,
  type PlateIn,
} from "./timeline";
import styles from "./ProofSheet.module.css";

/**
 * Proof sheet: a real client site developing print by print under dusk
 * light, scrubbed by scroll. One RAF loop reads window.scrollY, damps it,
 * and writes transform/opacity straight onto refs; React never re-renders
 * per frame, and the loop sleeps once the stage has settled. The still
 * contact sheet is the server-rendered default; the stage only takes over
 * when JS runs and reduced motion is not requested.
 */

const VIOLET = [139, 92, 246];
const devColor = (d: number) => {
  const t = smooth(clamp(d));
  return `rgb(${Math.round(lerp(VIOLET[0], 255, t))},${Math.round(lerp(VIOLET[1], 255, t))},${Math.round(lerp(VIOLET[2], 255, t))})`;
};

/* ---------- tiny write cache so unchanged values never touch the DOM ---------- */
type Cached = Element & { __c?: Record<string, string> };
function put(el: HTMLElement | SVGElement | null | undefined, prop: string, value: string) {
  if (!el) return;
  const c = ((el as Cached).__c ??= {});
  if (c[prop] === value) return;
  c[prop] = value;
  if (prop.startsWith("attr:")) el.setAttribute(prop.slice(5), value);
  else el.style.setProperty(prop, value);
}
const f2 = (n: number) => (Math.abs(n) < 0.005 ? "0" : n.toFixed(2));
const f3 = (n: number) => (n < 0.001 ? "0" : n > 0.999 ? "1" : n.toFixed(3));
function fade(el: HTMLElement | SVGElement | null | undefined, op: number) {
  put(el, "opacity", f3(op));
  put(el, "visibility", op < 0.001 ? "hidden" : "visible");
}

/* ---------- odometer reel ---------- */
function Reel({ items, kind, refCb }: { items: string[]; kind: "digit" | "month"; refCb: (el: HTMLSpanElement | null) => void }) {
  return (
    <span className={`${styles.reel} ${kind === "digit" ? styles.reelDigit : styles.reelMonth}`} aria-hidden="true">
      <span className={styles.strip} ref={refCb}>
        {items.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </span>
    </span>
  );
}
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

interface CardRefs {
  card: HTMLDivElement | null;
  shadow: HTMLDivElement | null;
  paper: HTMLDivElement | null;
  win: HTMLDivElement | null;
  toe: HTMLImageElement | null;
  mid: HTMLImageElement | null;
  full: HTMLImageElement | null;
  pan: HTMLImageElement | null;
  annot: HTMLDivElement | null;
  pencil: HTMLSpanElement | null;
  note: HTMLSpanElement | null;
  dark: HTMLDivElement | null;
}

type ReelKey = "d1" | "d0" | "mo" | "h1" | "h0" | "m1" | "m0" | "c2" | "c1" | "c0" | "p0";

/** 16:10 window height in card em (the print's own window). */
const WIN_H = 45.5;
const WIN_W = 72.8;

export function ProofSheet({ data }: { data: BuildHistory }) {
  const uid = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cards = useRef<CardRefs[]>(data.plates.map(() => ({}) as CardRefs));
  const layers = useRef<Record<string, HTMLElement | SVGElement | null>>({});
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const gridLabels = useRef<(HTMLSpanElement | null)[]>([]);
  const reels = useRef<Partial<Record<ReelKey, HTMLSpanElement | null>>>({});
  const factReels = useRef<(HTMLSpanElement | null)[][]>([]);
  const ticks = useRef<(HTMLSpanElement | null)[]>([]);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const conns = useRef<(SVGPathElement | null)[]>([]);
  const liveRegion = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  /** keyboard destination (plate index) while a smooth jump is in flight */
  const target = useRef<number | null>(null);
  const targetQ = useRef<number | null>(null);
  const [still, setStill] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [canMove, setCanMove] = useState(false);
  const stillRef = useRef(still);
  stillRef.current = still;

  const n = data.plates.length;
  const livePlate = data.plates[n - 1];

  const plateIn: PlateIn[] = useMemo(
    () =>
      data.plates.map((p, j) => ({
        hash: p.hash,
        stamp: p.stamp,
        // plates that carry a below-the-fold pan get extra scroll; the live
        // plate pans later, in the live phase, so it stays weight 1. The two
        // near-white opening prints are short so the drama arrives sooner.
        weight: p.pan && j < n - 1 ? 1.55 : j < 2 ? 0.7 : 1,
        panTo: p.pan ? p.pan.to : 0,
        panToMob: p.pan?.toMob,
      })),
    [data.plates, n],
  );

  const whens = useMemo(() => data.plates.map((p) => whenOf(p.iso, p.commit)), [data.plates]);
  const plateTimes = useMemo(() => data.plates.map((p) => timeFrac(data, Date.parse(p.iso))), [data]);
  const plateCommits = useMemo(() => data.plates.map((p) => commitFrac(data, p.commit)), [data]);
  const facts: [number, string][] = useMemo(
    () => [
      [data.totals.commits, "commits"],
      [data.totals.days, "days"],
      [n, "prints"],
    ],
    [data.totals.commits, data.totals.days, n],
  );

  /** q at which plate j is fully developed and annotated (for keyboard jumps). */
  const qForPlate = useCallback(
    (j: number) => {
      const total = plateIn.reduce((a, p) => a + p.weight, 0);
      const per = (PH.platesEnd - PH.platesStart) / total;
      let start = PH.platesStart;
      for (let i = 0; i < j; i++) start += plateIn[i].weight * per;
      return start + per * (plateIn[j].weight > 1 ? plateIn[j].weight - 0.05 : plateIn[j].weight * 0.98);
    },
    [plateIn],
  );

  const ctl = useRef<{ jump: (q: number) => void }>({ jump: () => {} });

  /* Client renders (in-app navigation) never run the inline script, so pick
     the view here, before the first paint, so the still sheet never flashes. */
  useLayoutEffect(() => {
    const r = rootRef.current;
    if (r && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !stillRef.current) {
      r.setAttribute("data-motion", "1");
    }
  }, []);

  /* Follow reduced motion both ways for the whole session. */
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduced(mq.matches);
      setCanMove(!mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!root || !track || !stage) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motionOK = () => !mq.matches && !stillRef.current;
    root.setAttribute("data-motion", motionOK() ? "1" : "0");
    if (!motionOK() || reduced) return;

    const html = document.documentElement;
    const stageW = () => stage.clientWidth || window.innerWidth;
    let g: Geo = geometry(stageW(), stage.clientHeight || window.innerHeight);
    let trackTop = 0;
    let travel = 1;
    let rulerW = 1;
    let q = 0;
    let p = 0;
    let pPrev = 0;
    let s = 0;
    let last = performance.now();
    let raf = 0;
    let running = false;
    let inView = false;
    let override: { q: number; s: number } | null = null;
    let announced = -1;
    let pending = -1;
    let announceTimer = 0;
    let mode = g.mode;
    let hi = false;
    let ariaPlate = -1;
    let gapPlate = -1;
    /** live window height in card em (taller than 16:10 on phones) */
    let winH = WIN_H;
    /** on-screen lengths of the two pencil loops (dashes are in screen px
        because the strokes are non-scaling inside stretched viewBoxes) */
    let pickLen = 0;
    let markLen = 0;
    const screenLen = (path: Element | null | undefined, svg: Element | null | undefined) => {
      if (!(path instanceof SVGPathElement) || !(svg instanceof SVGSVGElement)) return 0;
      const vb = svg.viewBox.baseVal;
      const r = svg.getBoundingClientRect();
      if (!vb.width || !r.width) return 0;
      const sx = r.width / vb.width;
      const sy = r.height / vb.height;
      const L = path.getTotalLength();
      let len = 0;
      let prev = path.getPointAtLength(0);
      for (let i = 1; i <= 96; i++) {
        const pt = path.getPointAtLength((L * i) / 96);
        len += Math.hypot((pt.x - prev.x) * sx, (pt.y - prev.y) * sy);
        prev = pt;
      }
      return Math.ceil(len) + 2;
    };

    const measure = () => {
      const vh = stage.clientHeight || window.innerHeight;
      g = geometry(stageW(), vh);
      const r = track.getBoundingClientRect();
      trackTop = r.top + window.scrollY;
      travel = Math.max(1, track.offsetHeight - vh);
      const rul = stage.querySelector<HTMLElement>(`.${styles.rulers}`);
      rulerW = rul ? rul.clientWidth : 1;
      const st = stage.style;
      st.setProperty("--cx", `${g.cx}px`);
      st.setProperty("--cy", `${g.cy}px`);
      st.setProperty("--em", `${g.W / 80}px`);
      st.setProperty("--em-live", `${(g.W * g.liveScale) / 80}px`);
      st.setProperty("--live-w", `${g.T}px`);
      st.setProperty("--live-top", `${g.liveTop}px`);
      st.setProperty("--live-bottom", `${g.liveTop + g.liveH}px`);
      // live window: 10px corners at full size, phone-shaped on phones
      const emLive = (g.W * g.liveScale) / 80;
      winH = g.mode === "mob" ? (WIN_W * g.liveH) / g.T : WIN_H;
      const liveCard = cards.current[n - 1].card;
      liveCard?.style.setProperty("--win-r", `${10 / emLive}em`);
      liveCard?.style.setProperty("--win-h", `${winH}em`);
      // contact-sheet slots: labels under each print, the pick loop round the last
      const ph = 0.70375;
      data.plates.forEach((_, k) => {
        const sl = gridSlot(k, n, g);
        const w = g.W * sl.s;
        const x = g.cx + sl.x;
        const y = g.cy + sl.y;
        const el = gridLabels.current[k];
        if (el) {
          el.style.left = `${x - w / 2}px`;
          el.style.top = `${y + (w * ph) / 2 + (g.mode === "mob" ? 5 : 10)}px`;
          el.style.width = `${w}px`;
        }
        if (k === n - 1) {
          st.setProperty("--pick-x", `${x - w * 0.62}px`);
          st.setProperty("--pick-y", `${y - w * ph * 0.7}px`);
          st.setProperty("--pick-w", `${w * 1.24}px`);
          st.setProperty("--pick-h", `${w * ph * 1.4 + (g.mode === "mob" ? 10 : 18)}px`);
        }
      });
      // pencil loops: dash = the loop's on-screen length
      const Ly = layers.current;
      pickLen = screenLen(Ly.pickPath, Ly.pick);
      markLen = screenLen(Ly.markPath, Ly.markSvg);
      Ly.pickPath?.style.setProperty("stroke-dasharray", `${pickLen}px ${pickLen}px`);
      Ly.markPath?.style.setProperty("stroke-dasharray", `${markLen}px ${markLen}px`);
      // pick each live image size once, from the size it ends at
      const dpr = window.devicePixelRatio || 1;
      const nextHi = g.T * dpr > (g.mode === "desk" ? 1400 : 760);
      if (g.mode !== mode || nextHi !== hi) {
        // breakpoint or density crossed: drop loaded sources so the right set loads
        mode = g.mode;
        hi = nextHi;
        loadedFor = -2;
        cards.current.forEach((c) =>
          [c.toe, c.mid, c.full, c.pan].forEach((img) => {
            if (img) {
              img.removeAttribute("src");
              delete img.dataset.u;
            }
          }),
        );
      }
      // force a full rewrite after geometry changes
      stage.querySelectorAll("*").forEach((el) => delete (el as Cached).__c);
      delete (root as Cached).__c;
    };

    /* ---------- image loading: decode ahead, drop what is far behind ---------- */
    const setSrc = (img: HTMLImageElement | null, url?: string) => {
      if (!img || !url || img.dataset.u === url) return;
      img.dataset.u = url;
      img.src = url;
      img.decode?.().catch(() => {});
    };
    const drop = (img: HTMLImageElement | null) => {
      if (!img || !img.dataset.u) return;
      img.removeAttribute("src");
      delete img.dataset.u;
    };
    let loadedFor = -2;
    let near = false;
    const load = (cur: number, qq: number) => {
      if (!near) return;
      const key = cur * 10 + (qq > 0.5 ? 1 : 0) + (qq > 0.7 ? 2 : 0);
      if (key === loadedFor) return;
      loadedFor = key;
      const set = g.mode;
      data.plates.forEach((pl, j) => {
        const c = cards.current[j];
        const a = pl[set];
        const isLive = j === n - 1;
        const full = isLive && hi && a.fullHi ? a.fullHi : a.full;
        const close = j >= cur - 1 && j <= cur + 2;
        if (close || qq > 0.5) setSrc(c.full, full);
        if (close) {
          setSrc(c.toe, a.toe);
          if (a.mid) setSrc(c.mid, a.mid);
          if (a.pan && !isLive) setSrc(c.pan, a.pan);
        } else if (set === "mob" && j < cur - 2) {
          // phones keep memory low; desktop keeps them (they are cached anyway)
          drop(c.toe);
          drop(c.mid);
        }
      });
      if (qq > 0.7) {
        const a = livePlate[set];
        setSrc(cards.current[n - 1].pan, hi && a.panHi ? a.panHi : a.pan);
      }
    };

    /* ---------- render one q ---------- */
    const render = (qq: number, ss: number) => {
      const sc = scene(qq, ss, plateIn, g);
      load(sc.plate, qq);
      const mob = g.mode === "mob";

      sc.cards.forEach((c, k) => {
        const r = cards.current[k];
        const isLive = k === n - 1;
        const base = isLive ? 1 / g.liveScale : 1;
        fade(r.card, c.op);
        if (c.op < 0.001) return;
        put(
          r.card,
          "transform",
          `translate3d(${f2(c.x)}px,${f2(c.y)}px,${f2(c.z)}px) rotateX(${f2(c.rx)}deg) rotateY(${f2(c.ry)}deg) rotateZ(${f2(c.rz)}deg) scale(${(c.s * base).toFixed(4)})`,
        );
        fade(r.shadow, c.shadowOp);
        put(r.shadow, "transform", `scale(${f2(c.shadowS)})`);
        fade(r.paper, c.paper);
        fade(r.toe, c.toe);
        fade(r.mid, c.mid);
        fade(r.full, c.full);
        if (isLive && mob) {
          // the 16:10 print opens downward into the phone-shaped page
          const cut = (winH - WIN_H) * (1 - sc.reveal);
          put(r.win, "clip-path", `inset(0 0 ${cut.toFixed(3)}em 0 round var(--win-r))`);
        } else if (isLive) {
          put(r.win, "clip-path", "none");
        }
        if (r.pan) {
          const ratio = (mob ? data.plates[k].mob.panRatio : data.plates[k].desk.panRatio) ?? 1;
          const winAspect = isLive ? (winH / WIN_W) : WIN_H / WIN_W;
          const travelPct = Math.max(0, 1 - winAspect / ratio) * 100;
          fade(r.pan, c.panOp * c.full);
          put(r.pan, "transform", `translate3d(0,${(-c.pan * travelPct).toFixed(3)}%,0)`);
        }
        fade(r.annot, c.annotOp);
        put(r.pencil, "clip-path", `inset(0 calc(100% - ${c.chars}ch) 0 0)`);
        fade(r.note, c.noteOp);
        fade(r.dark, c.dark);
      });

      const L = layers.current;
      fade(L.scrim, sc.scrim);
      // the page sky already carries the 0.10 base glow; this layer is the lift above it
      fade(L.horizon, Math.max(0, sc.horizon - 0.1) * 1.8);
      fade(L.lamp, sc.lamp);
      put(L.lamp, "transform", `scale(${f2(sc.lampS)})`);
      fade(L.underglow, sc.underglow);
      fade(L.reflect, sc.reflect);
      fade(L.rail, sc.rail);

      sc.labels.forEach((lb, j) => {
        const el = labels.current[j];
        fade(el, lb.op);
        if (lb.op > 0) put(el, "color", devColor(lb.dev));
      });

      /* odometer */
      const A = whens[sc.odo.a];
      const B = whens[sc.odo.b];
      const t = sc.odo.t;
      const R = reels.current;
      const roll = (el: HTMLSpanElement | null | undefined, pos: number, len: number) =>
        put(el, "transform", `translate3d(0,${(-(pos / len) * 100).toFixed(3)}%,0)`);
      const day = lerp(A.day, B.day, t);
      const hour = lerp(A.hour, B.hour, t);
      const min = lerp(A.minute, B.minute, t);
      const com = lerp(A.commit, B.commit, t);
      const plateNo = lerp(sc.odo.a + 1, sc.odo.b + 1, t);
      roll(R.d1, reel(day, 1), 11);
      roll(R.d0, reel(day, 0), 11);
      roll(R.mo, lerp(A.month, B.month, t), 12);
      roll(R.h1, reel(hour, 1), 11);
      roll(R.h0, reel(hour, 0), 11);
      roll(R.m1, reel(min, 1), 11);
      roll(R.m0, reel(min, 0), 11);
      roll(R.c2, reel(com, 2), 11);
      roll(R.c1, reel(com, 1), 11);
      roll(R.c0, reel(com, 0), 11);
      roll(R.p0, reel(plateNo, 0), 11);

      /* rulers: fade the drawing, but never hide the slider while it has focus */
      put(L.rulers, "opacity", f3(sc.ruler.op));
      const keepFocus = !!L.rulers?.contains(document.activeElement);
      put(L.rulers, "visibility", sc.ruler.op < 0.001 && !keepFocus ? "hidden" : "visible");
      put(sliderRef.current, "pointer-events", sc.ruler.op < 0.05 ? "none" : "auto");
      const ta = plateTimes[sc.ruler.a];
      const tb = plateTimes[sc.ruler.b];
      const ca = plateCommits[sc.ruler.a];
      const cb = plateCommits[sc.ruler.b];
      const hx = lerp(ta, tb, sc.ruler.t) * rulerW;
      put(L.headTime, "transform", `translate3d(${f2(hx)}px,0,0)`);
      put(L.headCommit, "transform", `translate3d(${f2(lerp(ca, cb, sc.ruler.t) * rulerW)}px,0,0)`);
      ticks.current.forEach((el, j) => put(el, "opacity", j < sc.plate ? "0.6" : j === sc.plate ? "1" : "0.22"));
      dots.current.forEach((el, j) => put(el, "opacity", j < sc.plate ? "0.75" : j === sc.plate ? "1" : "0.3"));
      conns.current.forEach((el, j) => put(el, "opacity", j === sc.plate ? "0.55" : "0.08"));
      put(L.axis, "opacity", f3(lerp(0.7, 1, sc.axis)));
      if (sc.gapNote.plate !== gapPlate) {
        gapPlate = sc.gapNote.plate;
        const j = gapPlate;
        const gd = j > 0 ? gapDays(data.plates[j - 1].iso, data.plates[j].iso) : 0;
        if (L.gap) L.gap.textContent = gd >= 2 ? `+${gd} days` : "";
      }
      fade(L.gap, sc.gapNote.op);
      put(L.gap, "transform", `translate3d(${f2(lerp(ta, tb, 0.5) * rulerW)}px,0,0) translateX(-50%)`);

      /* contact sheet: labels and the pencil pick */
      fade(L.gridLabels, sc.gridLabels);
      fade(L.pick, sc.pick.op);
      put(L.pickPath, "stroke-dashoffset", `${(pickLen * (1 - sc.pick.draw)).toFixed(1)}px`);

      /* live */
      fade(L.liveAddr, sc.liveChrome);
      fade(L.devAddr, 1 - sc.liveChrome);
      fade(L.liveNote, sc.liveNote);
      fade(L.mark, sc.mark > 0 ? 1 : 0);
      put(L.markPath, "stroke-dashoffset", `${(markLen * (1 - easeOutCubic(span(sc.mark, 0, 0.75)))).toFixed(1)}px`);
      put(L.markText, "opacity", f3(span(sc.mark, 0.5, 1)));
      fade(L.facts, sc.facts);
      put(L.facts, "color", devColor(sc.facts));
      const e = easeOutCubic(span(sc.facts, 0, 0.8));
      facts.forEach(([num], i) => {
        const v = num * e;
        factReels.current[i]?.forEach((el, k) => roll(el, reel(v, k), 11));
      });
      put(root, "attr:data-live", sc.facts > 0.5 ? "1" : "0");

      /* a11y: slider value follows the stage unless a key jump is in flight */
      if (target.current !== null && targetQ.current !== null && Math.abs(qq - targetQ.current) < 0.003) {
        target.current = null;
        targetQ.current = null;
        ariaPlate = -1;
      }
      if (target.current === null && sc.plate !== ariaPlate && sliderRef.current) {
        ariaPlate = sc.plate;
        const pl = data.plates[sc.plate];
        sliderRef.current.setAttribute("aria-valuenow", String(sc.plate + 1));
        sliderRef.current.setAttribute("aria-valuetext", `${pl.label}, ${pl.alt.replace(/^.*? at /, "")}`);
      }
      /* caption announcement once a print has settled for 600 ms, only in view */
      if (inView) {
        if (sc.plate !== announced && sc.plate !== pending) {
          pending = sc.plate;
          window.clearTimeout(announceTimer);
          const j = sc.plate;
          announceTimer = window.setTimeout(() => {
            announced = j;
            pending = -1;
            const pl = data.plates[j];
            if (liveRegion.current) liveRegion.current.textContent = `${j + 1} of ${n}, ${pl.label}. ${pl.caption}. ${pl.hash}, ${pl.stamp}.`;
          }, 600);
        } else if (sc.plate === announced && pending !== -1) {
          window.clearTimeout(announceTimer);
          pending = -1;
        }
      }
    };

    /* ---------- loop: runs while in view and moving, sleeps when settled ---------- */
    const progress = () => clamp((window.scrollY - trackTop) / travel);
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(64, now - last);
      last = now;
      let settled = true;
      if (override) {
        render(override.q, override.s);
      } else {
        p = progress();
        const v = (Math.abs(p - pPrev) / Math.max(dt, 1)) * 1000; // progress per second
        pPrev = p;
        const sTarget = smooth(clamp((v - 0.05) / 0.25));
        s += (sTarget - s) * (1 - Math.pow(sTarget > s ? 0.7 : 0.94, dt / 16.67));
        if (s < 1e-3) s = 0;
        if (p >= 1 || p <= 0) {
          // unpinned: nothing to lag behind, land exactly on the edge
          q = p;
        } else {
          let k = g.mode === "mob" ? 0.3 : 0.86;
          if (p > 0.985 || p < 0.015) k = Math.min(k, 0.5);
          q += (p - q) * (1 - Math.pow(k, dt / 16.67));
          if (Math.abs(p - q) < 0.00005) q = p;
        }
        render(q, s);
        settled = q === p && s === 0;
      }
      if (running && !settled) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!running || raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!motionOK() || running || document.hidden) return;
      running = true;
      root.setAttribute("data-active", "1");
      // site-wide canvases (grain, dot grid) hold still while the stage runs
      html.dataset.proof = "1";
      kick();
    };
    const stop = () => {
      running = false;
      root.setAttribute("data-active", "0");
      delete html.dataset.proof;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    measure();
    q = p = pPrev = progress();
    render(q, 0);

    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          inView = en.isIntersecting;
          if (inView) start();
          else {
            stop();
            q = p = progress();
            render(q, 0);
          }
        }
      },
      { rootMargin: "10% 0px" },
    );
    io.observe(track);
    // start fetching the first prints a viewport and a half before arrival
    const pre = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          near = true;
          load(0, 0);
          pre.disconnect();
        }
      },
      { rootMargin: "150% 0px" },
    );
    pre.observe(track);

    const onScroll = () => kick();
    window.addEventListener("scroll", onScroll, { passive: true });
    // the reader takes over from a keyboard jump
    const onTakeOver = () => {
      target.current = null;
      targetQ.current = null;
      ariaPlate = -1;
    };
    window.addEventListener("wheel", onTakeOver, { passive: true });
    window.addEventListener("touchstart", onTakeOver, { passive: true });
    const onVis = () => (document.hidden ? stop() : inView && start());
    document.addEventListener("visibilitychange", onVis);
    const onResize = () => {
      measure();
      render(q, s);
      kick();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(track);
    ro.observe(stage);
    window.addEventListener("resize", onResize);

    ctl.current.jump = (qt: number) => {
      targetQ.current = qt;
      window.scrollTo({ top: trackTop + qt * travel, behavior: "smooth" });
    };

    const hookOn =
      process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("proofhook");
    type Hook = { set: (q: number, s?: number) => void; goto: (q: number, s?: number) => void; release: () => void; geo: () => Geo };
    const w = window as unknown as { __proof?: Hook };
    if (hookOn) {
      w.__proof = {
        set: (qq: number, ss = 0) => {
          override = { q: clamp(qq), s: ss };
          render(override.q, ss);
        },
        goto: (qq: number, ss = 0) => {
          // scroll so the stage is pinned at this q, then hold it there
          window.scrollTo({ top: Math.round(trackTop + clamp(qq) * travel), behavior: "instant" as ScrollBehavior });
          near = true;
          override = { q: clamp(qq), s: ss };
          render(override.q, ss);
        },
        release: () => {
          override = null;
          kick();
        },
        geo: () => g,
      };
    }

    return () => {
      stop();
      io.disconnect();
      pre.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onTakeOver);
      window.removeEventListener("touchstart", onTakeOver);
      document.removeEventListener("visibilitychange", onVis);
      window.clearTimeout(announceTimer);
      if (hookOn) delete w.__proof;
    };
  }, [data, plateIn, whens, plateTimes, plateCommits, qForPlate, n, livePlate, still, reduced, facts]);

  const setSlider = (j: number) => {
    const el = sliderRef.current;
    if (!el) return;
    const pl = data.plates[j];
    el.setAttribute("aria-valuenow", String(j + 1));
    el.setAttribute("aria-valuetext", `${pl.label}, ${pl.alt.replace(/^.*? at /, "")}`);
  };

  const onSliderKey = (e: React.KeyboardEvent) => {
    const now = target.current ?? Number(sliderRef.current?.getAttribute("aria-valuenow") ?? "1") - 1;
    let j = now;
    let end = false;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") j = Math.min(n - 1, now + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") j = Math.max(0, now - 1);
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") {
      j = n - 1;
      end = true;
    } else return;
    e.preventDefault();
    target.current = j;
    // report the destination right away; End goes to the real ending
    setSlider(j);
    ctl.current.jump(end ? PH.factsEnd : qForPlate(j));
  };

  const toggleStill = () => {
    const next = !still;
    setStill(next);
    const root = rootRef.current;
    if (!root) return;
    root.setAttribute("data-motion", next ? "0" : "1");
    // keep the reader at the top of the section in either view
    const top = root.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: "auto" });
  };

  const refLayer = (k: string) => (el: HTMLElement | SVGElement | null) => {
    layers.current[k] = el;
  };
  const refReel = (k: ReelKey) => (el: HTMLSpanElement | null) => {
    reels.current[k] = el;
  };
  const endId = `${uid}-end`;
  const headId = `${uid}-head`;
  const first = data.plates[0];

  return (
    <section
      ref={rootRef}
      className={styles.root}
      aria-labelledby={headId}
      suppressHydrationWarning
      style={{ ["--live-avg" as string]: data.liveAvg }}
    >
      {/* Pick the view before first paint so the page never jumps (server-rendered loads). */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "(function(s){try{var r=s.parentElement;if(!matchMedia('(prefers-reduced-motion: reduce)').matches)r.setAttribute('data-motion','1')}catch(e){}})(document.currentScript)",
        }}
      />
      <h2 id={headId} className={styles.srOnly}>
        Proof sheet: {data.client}, built commit by commit
      </h2>
      <a href={`#${endId}`} className={`${styles.ctrl} ${styles.skip}`}>
        skip
      </a>
      <div className={styles.controls}>
        {canMove ? (
          <button type="button" className={styles.ctrl} onClick={toggleStill} aria-pressed={still}>
            {still ? "motion" : "still"}
          </button>
        ) : null}
      </div>

      <ol className={styles.srOnly} aria-label={`All ${data.totals.commits} commits`}>
        {data.commits.map((c, i) => {
          const pl = c.plate !== undefined ? data.plates[c.plate] : null;
          const d = new Date(c.t);
          const when = d.toLocaleString("en-AU", {
            timeZone: "Australia/Sydney",
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
          });
          return (
            <li key={c.h + i}>
              {c.h}, {when}
              {pl ? `, print: ${pl.label}` : ""}
              {c.failed ? ", build failed" : ""}
            </li>
          );
        })}
      </ol>
      <div ref={liveRegion} className={styles.srOnly} aria-live="polite" aria-atomic="true" />

      <ContactSheet data={data} />

      <div ref={trackRef} className={styles.track}>
        <div ref={stageRef} className={styles.stage}>
          {/* scrim first: it is the dark ground over the page's white, so the
              horizon glow has to sit on top of it rather than under it */}
          <div ref={refLayer("scrim")} className={`${styles.layer} ${styles.scrim}`} aria-hidden="true" />
          <div ref={refLayer("horizon")} className={`${styles.layer} ${styles.horizon}`} aria-hidden="true" />
          <div ref={refLayer("lamp")} className={`${styles.layer} ${styles.lamp}`} aria-hidden="true" />
          <div ref={refLayer("underglow")} className={`${styles.layer} ${styles.underglow}`} aria-hidden="true" />
          <div ref={refLayer("reflect")} className={`${styles.layer} ${styles.reflect}`} aria-hidden="true" />

          {data.plates.map((pl, k) => {
            const r = cards.current[k];
            const isLive = k === n - 1;
            return (
              <div
                key={pl.hash}
                ref={(el) => {
                  r.card = el;
                }}
                className={`${styles.card} ${isLive ? styles.cardLive : ""}`}
                role="img"
                aria-label={pl.alt}
              >
                <div ref={(el) => { r.shadow = el; }} className={styles.shadow} aria-hidden="true" />
                <div ref={(el) => { r.paper = el; }} className={styles.paper} aria-hidden="true" />
                <div ref={(el) => { r.win = el; }} className={styles.win} aria-hidden="true">
                  {/* eslint-disable @next/next/no-img-element */}
                  <img ref={(el) => { r.toe = el; }} alt="" decoding="async" />
                  <img ref={(el) => { r.mid = el; }} alt="" decoding="async" />
                  <img ref={(el) => { r.full = el; }} alt="" decoding="async" />
                  {pl.pan ? <img ref={(el) => { r.pan = el; }} alt="" decoding="async" className={styles.panImg} /> : null}
                  {/* eslint-enable @next/next/no-img-element */}
                </div>
                <div ref={(el) => { r.annot = el; }} className={styles.annot} aria-hidden="true">
                  <span ref={(el) => { r.pencil = el; }} className={styles.pencil}>
                    {`${pl.hash}  ${pl.stamp}`}
                  </span>
                  {pl.pan && !isLive ? (
                    <span ref={(el) => { r.note = el; }} className={styles.note}>
                      {`${pl.pan.hash}  ${pl.pan.note}`}
                    </span>
                  ) : null}
                </div>
                <div ref={(el) => { r.dark = el; }} className={styles.dark} aria-hidden="true" />
              </div>
            );
          })}

          <div ref={refLayer("gridLabels")} className={styles.gridLabels} aria-hidden="true">
            {data.plates.map((pl, j) => (
              <span key={pl.hash} ref={(el) => { gridLabels.current[j] = el; }} className={styles.gridLabel}>
                <span>{pl.label.toLowerCase()}</span>
                <span className={styles.gridDate}>{pl.stamp.slice(0, 6)}</span>
              </span>
            ))}
          </div>
          <svg ref={refLayer("pick")} className={styles.pick} viewBox="0 0 200 140" preserveAspectRatio="none" aria-hidden="true">
            <path ref={refLayer("pickPath")} d={LOOP_D} />
          </svg>

          <div ref={refLayer("rail")} className={styles.rail} aria-hidden="true">
            <p className={styles.kicker}>proof sheet</p>
            <div className={styles.labels}>
              {data.plates.map((pl, j) => (
                <span key={pl.hash} ref={(el) => { labels.current[j] = el; }} className={styles.label}>
                  {pl.label.toLowerCase()}
                </span>
              ))}
            </div>
            <div className={styles.meta}>
              <span className={styles.metaRow}>
                <span className={styles.metaKey}>print</span>
                <span className={styles.metaVal}>
                  0<Reel items={DIGITS} kind="digit" refCb={refReel("p0")} />
                  <span className={styles.metaOf}>/{String(n).padStart(2, "0")}</span>
                </span>
              </span>
              <span className={styles.metaRow}>
                <span className={styles.metaKey}>date</span>
                <span className={styles.metaVal}>
                  <Reel items={DIGITS} kind="digit" refCb={refReel("d1")} />
                  <Reel items={DIGITS} kind="digit" refCb={refReel("d0")} />{" "}
                  <Reel items={MONTHS} kind="month" refCb={refReel("mo")} />{"  "}
                  <Reel items={DIGITS} kind="digit" refCb={refReel("h1")} />
                  <Reel items={DIGITS} kind="digit" refCb={refReel("h0")} />:
                  <Reel items={DIGITS} kind="digit" refCb={refReel("m1")} />
                  <Reel items={DIGITS} kind="digit" refCb={refReel("m0")} />
                </span>
              </span>
              <span className={styles.metaRow}>
                <span className={styles.metaKey}>commit</span>
                <span className={styles.metaVal}>
                  <Reel items={DIGITS} kind="digit" refCb={refReel("c2")} />
                  <Reel items={DIGITS} kind="digit" refCb={refReel("c1")} />
                  <Reel items={DIGITS} kind="digit" refCb={refReel("c0")} />
                  <span className={styles.metaOf}>/{data.totals.commits}</span>
                </span>
              </span>
              <span className={`${styles.metaRow} ${styles.metaAddr}`}>
                <span className={styles.metaKey}>host</span>
                <span ref={refLayer("devAddr")} className={styles.metaVal}>
                  {data.devHost}
                </span>
              </span>
            </div>
          </div>

          <div ref={refLayer("rulers")} className={styles.rulers}>
            <Rulers
              data={data}
              refs={{
                plateTicks: (el, i) => {
                  ticks.current[i] = el;
                },
                plateDots: (el, i) => {
                  dots.current[i] = el;
                },
                connectors: (el, i) => {
                  conns.current[i] = el;
                },
                headTime: refLayer("headTime"),
                headCommit: refLayer("headCommit"),
                gap: refLayer("gap"),
                axis: refLayer("axis"),
              }}
            />
            <div
              ref={sliderRef}
              className={styles.slider}
              role="slider"
              tabIndex={0}
              aria-label="Print"
              aria-valuemin={1}
              aria-valuemax={n}
              aria-valuenow={1}
              aria-valuetext={`${first.label}, ${first.alt.replace(/^.*? at /, "")}`}
              onKeyDown={onSliderKey}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const f = (e.clientX - r.left) / r.width;
                let best = 0;
                plateTimes.forEach((t, j) => {
                  if (Math.abs(t - f) < Math.abs(plateTimes[best] - f)) best = j;
                });
                target.current = best;
                setSlider(best);
                ctl.current.jump(qForPlate(best));
              }}
            />
          </div>

          <span ref={refLayer("liveAddr")} className={styles.liveAddr} aria-hidden="true">
            <Lock size={11} strokeWidth={1.6} />
            {data.liveHost}
          </span>
          {livePlate.pan ? (
            <span ref={refLayer("liveNote")} className={styles.liveNote} aria-hidden="true">
              {`${livePlate.pan.hash}  ${livePlate.pan.note}`}
            </span>
          ) : null}
          <span ref={refLayer("mark")} className={styles.mark} aria-hidden="true">
            <svg ref={refLayer("markSvg")} viewBox="0 0 160 70" preserveAspectRatio="none">
              <path ref={refLayer("markPath")} d={MARK_D} />
            </svg>
            <span ref={refLayer("markText")} className={styles.markText}>
              live
            </span>
          </span>
          <div ref={refLayer("facts")} className={styles.facts}>
            {facts.map(([num, key], i) => {
              const digits = String(num).length;
              factReels.current[i] ??= [];
              return (
                <span key={key} className={styles.fact}>
                  <span className={styles.factNum} aria-hidden="true">
                    {Array.from({ length: digits }, (_, d) => digits - 1 - d).map((k) => (
                      <Reel
                        key={k}
                        items={DIGITS}
                        kind="digit"
                        refCb={(el) => {
                          factReels.current[i][k] = el;
                        }}
                      />
                    ))}
                  </span>
                  <span className={styles.srOnly}>{num}</span>
                  <span className={styles.factKey}>{key}</span>
                </span>
              );
            })}
            <a className={styles.visit} href={data.liveUrl} target="_blank" rel="noopener noreferrer">
              visit
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
      <div id={endId} tabIndex={-1} />
    </section>
  );
}
