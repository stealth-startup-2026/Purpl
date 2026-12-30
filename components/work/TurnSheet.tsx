"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { holdPebble } from "@/components/brand/holdPebble";
import type { Back } from "./projects";
import styles from "./TurnSheet.module.css";

const STRIPS = 14;
const TURN_MS = 700;
/** How far the last strip is behind the first, as a share of one strip's own turn. */
const LAG = 0.55;
const OPEN_MS = 320;
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
/** A live page that takes longer than this never takes over from its picture. */
const PATIENCE = 12000;
const RATIO = 10 / 16;
/** How far the live page scrolls by itself once, to show that it is one: this share of what can be seen of it. */
const NOD = 0.34, NOD_MS = 2100;
/** How wide a live page is laid out, unless it says otherwise. */
const WIDE = 1280, NARROW = 390;
const onPhone = () => window.innerWidth < 768;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Light from the front, a little to the left. Flat paper is as it was; the bend is darker or catches it. */
function shine(angle: number, side: 1 | -1) {
  const facing = Math.max(0, side * (Math.sin(angle) * -0.42 + Math.cos(angle) * 0.9075));
  const dark = clamp((0.9075 - facing) / 0.9075) * 0.62;
  const bright = clamp((facing - 0.9075) / 0.0925) ** 2 * 0.4;
  return bright > 0 ? `rgba(255,255,255,${bright.toFixed(3)})` : `rgba(26,13,43,${dark.toFixed(3)})`;
}

/** The sheet cut into upright strips, joined edge to edge, with a picture on each side. */
function bend(host: HTMLElement, seen: Element, unseen: Element) {
  const { width, height } = host.getBoundingClientRect();
  const root = document.createElement("div");
  root.className = styles.bend;
  root.setAttribute("aria-hidden", "true");
  const eye = width * 3;
  root.style.perspective = `${eye}px`;
  const shadow = root.appendChild(document.createElement("div"));
  shadow.className = styles.shadow;
  const sheet = root.appendChild(document.createElement("div"));
  sheet.className = styles.sheet;

  // Whole pixels, so nothing shifts when the strips take over from the flat picture.
  const cuts = Array.from({ length: STRIPS + 1 }, (_, i) => (i < STRIPS ? Math.round((i * width) / STRIPS) : width));
  const strips = cuts.slice(0, -1).map((from, i) => {
    // A pixel under the next strip, so no light comes through the joint.
    const wide = cuts[i + 1] - from + (i < STRIPS - 1 ? 1 : 0);
    const strip = sheet.appendChild(document.createElement("div"));
    strip.className = styles.strip;
    strip.style.width = `${wide}px`;
    const shades = [seen, unseen].map((picture, side) => {
      const face = strip.appendChild(document.createElement("div"));
      face.className = side ? styles.behind : styles.before;
      const leaf = face.appendChild(document.createElement("div"));
      leaf.className = styles.leaf;
      leaf.style.cssText = `width:${width}px;height:${height}px;left:${side ? from + wide - width : -from}px`;
      leaf.append(picture.cloneNode(true));
      const shade = face.appendChild(document.createElement("div"));
      shade.className = styles.shade;
      return shade;
    });
    return { strip, shades, length: cuts[i + 1] - from };
  });
  root.querySelectorAll("img").forEach((img) => { img.loading = "eager"; img.decoding = "sync"; });
  root.style.visibility = "hidden";
  host.append(root);

  return {
    ready: Promise.race([
      Promise.all(Array.from(root.querySelectorAll("img"), (img) => img.decode().catch(() => {}))),
      new Promise((done) => window.setTimeout(done, 250)),
    ]),
    show: () => { root.style.visibility = ""; },
    /** `at` from 0 to 1; `way` is where the pulled edge goes: -1 left, 1 right. */
    pose(at: number, way: 1 | -1) {
      const angles = strips.map((_, i) => {
        const place = i / (STRIPS - 1);
        const behind = way < 0 ? 1 - place : place;
        return way * Math.PI * smooth(clamp(at * (1 + LAG) - behind * LAG));
      });
      const xs = [0], zs = [0];
      angles.forEach((a, i) => {
        xs.push(xs[i] + strips[i].length * Math.cos(a));
        zs.push(zs[i] - strips[i].length * Math.sin(a));
      });
      const middle = xs.reduce((sum, x) => sum + x, 0) / xs.length;
      // Held back so that its nearest edge stays in the plane of the window, and is never cut off by it.
      const near = Math.max(...zs);
      const left = at === 0 || at === 1 ? (at ? width : 0) : width / 2 - middle;
      strips.forEach(({ strip, shades }, i) => {
        strip.style.transform = `translate3d(${left + xs[i]}px,0,${zs[i] - near}px) rotateY(${angles[i]}rad)`;
        const start = i ? (angles[i - 1] + angles[i]) / 2 : angles[i];
        const end = i < STRIPS - 1 ? (angles[i] + angles[i + 1]) / 2 : angles[i];
        shades[0].style.background = `linear-gradient(90deg,${shine(start, 1)},${shine(end, 1)})`;
        shades[1].style.background = `linear-gradient(90deg,${shine(end, -1)},${shine(start, -1)})`;
      });
      const lift = Math.sin(Math.PI * at);
      // Under the sheet as it is seen: what is further back is smaller.
      const sizes = zs.map((z) => eye / (eye + near - z));
      const seenAt = xs.map((x, i) => width / 2 + (left + x - width / 2) * sizes[i]);
      const from = Math.min(...seenAt), to = Math.max(...seenAt);
      shadow.style.transform = `translate(${from}px,${lift * 10}px) scale(${(to - from) / width},${Math.min(...sizes)})`;
      shadow.style.opacity = `${lift * 0.26}`;
    },
    remove: () => root.remove(),
  };
}

interface Props {
  back: Back;
  /** The project's name, for the live page's title. */
  name: string;
  /** The front: the picture as it is on every other project. */
  stage: RefObject<HTMLDivElement | null>;
  /** The part of the window that scrolls. */
  body: RefObject<HTMLDivElement | null>;
  /** The live page is open across the whole window, over the write-up. */
  covered: boolean;
  onCover: (covered: boolean) => void;
}

/**
 * The other side of a project's picture: what its owner got. Lies over the front
 * in the same cell, with the button that turns the sheet under both.
 */
export function TurnSheet({ back, name, stage, body, covered, onCover }: Props) {
  const over = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLIFrameElement>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  const [turning, setTurning] = useState(false);
  /** Where the sheet is going, which is what the button undoes. */
  const [towards, setTowards] = useState<"front" | "back">("front");
  /** How wide the live page is laid out, once it may load. */
  const [layout, setLayout] = useState(0);
  const [live, setLive] = useState(false);
  const [using, setUsing] = useState(false);
  /** On a phone the back is taller than the picture was, from the moment it lands. */
  const [tall, setTall] = useState(false);
  /** Opened by a key: large, but the focus never goes in, because no key would bring it back out. */
  const [keyed, setKeyed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const nod = useRef<Animation | null>(null);
  const now = useRef({ side, using, tall, layout });
  useLayoutEffect(() => { now.current = { side, using, tall, layout }; });
  const motion = useRef<{ sheet: ReturnType<typeof bend>; at: number; way: 1 | -1; to: 0 | 1; frame: number; held: boolean } | null>(null);
  const alive = useRef(true);
  /** The sheet is folding back up before it turns, or fading. */
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      busy.current = false;
      if (motion.current) cancelAnimationFrame(motion.current.frame);
      motion.current?.sheet.remove();
      motion.current = null;
    };
  }, []);

  /** The hidden side cannot be reached, and neither can be while the sheet is moving. */
  useLayoutEffect(() => {
    const front = stage.current;
    if (!front) return;
    front.inert = turning || side === "back";
    front.style.visibility = turning ? "hidden" : "";
    return () => { front.inert = false; front.style.visibility = ""; };
  }, [stage, side, turning]);

  // Two 3D pictures never run together, and the turn has the machine to itself.
  const away = turning || side === "back";
  useEffect(() => (away ? holdPebble() : undefined), [away]);

  /** How large the sheet is while the live page is being used. */
  const room = useCallback(() => {
    const front = stage.current!, scroller = body.current!;
    const small = front.offsetWidth;
    if (onPhone()) {
      return { width: small, height: Math.max(small * RATIO, Math.min(window.innerHeight * 0.62, window.innerHeight - scroller.offsetTop - 160)) };
    }
    const width = scroller.clientWidth - 2 * front.getBoundingClientRect().left + 2 * scroller.getBoundingClientRect().left;
    // Never so tall that the button under it is out of reach, however short the window.
    return { width: Math.round(width), height: Math.round(Math.max(120, window.innerHeight - 48 - scroller.offsetTop - 12 - 48 - 12)) };
  }, [stage, body]);

  /** Puts the sheet and its live page at the size they should be, moving there if asked. */
  const fit = useCallback((moving = false) => {
    const sheet = over.current, front = stage.current, frame = page.current;
    if (!sheet || !front || !body.current) return Promise.resolve();
    const { layout: wide } = now.current;
    const open = now.current.using || (now.current.tall && onPhone());
    const from = { width: sheet.offsetWidth, height: sheet.offsetHeight };
    const small = { width: front.offsetWidth, height: front.offsetHeight };
    const to = open ? room() : small;
    sheet.style.width = open ? `${to.width}px` : "";
    sheet.style.height = open ? `${to.height}px` : "";
    const scale = wide ? to.width / wide : 1;
    // Longer than can be seen until it is used, so it has something to scroll to. We cannot scroll another site's page, only move it.
    const high = Math.ceil((to.height * (now.current.using || calm() ? 1 : 1 + NOD)) / scale);
    const moves = moving && !calm();
    if (frame) {
      const before = from.width / wide;
      frame.style.width = `${wide}px`;
      frame.style.transform = `scale(${scale})`;
      frame.style.height = `${moves ? Math.max(high, Math.ceil(from.height / before)) : high}px`;
      if (moves) frame.animate([{ transform: `scale(${before})` }, { transform: `scale(${scale})` }], { duration: OPEN_MS, easing: EASE });
    }
    if (!moves) return Promise.resolve();
    const px = ({ width, height }: typeof from) => ({ width: `${width}px`, height: `${height}px` });
    return sheet.animate([px(from), px(to)], { duration: OPEN_MS, easing: EASE }).finished
      // Not if the live page came while this was moving: it has its own height by then.
      .then(() => { if (page.current && wide) page.current.style.height = `${high}px`; }, () => {});
  }, [stage, body, room]);

  useLayoutEffect(() => { void fit(); }, [fit, layout]);
  useEffect(() => {
    const again = () => {
      // A phone turned on its side has the wide layout, where the open page lies over the write-up.
      if (now.current.using) {
        const wide = window.innerWidth >= 768;
        onCover(wide);
        if (wide) body.current?.scrollTo({ top: 0 });
      }
      void fit();
    };
    // Opening and closing change the front's height too, and already know where they are going.
    const watch = new ResizeObserver(() => { if (!over.current?.getAnimations().length) again(); });
    if (stage.current) watch.observe(stage.current);
    window.addEventListener("resize", again);
    return () => { watch.disconnect(); window.removeEventListener("resize", again); };
  }, [fit, stage, body, onCover]);

  /** One press on the live page: it opens out to a size it can be used at, and takes every touch from then on. */
  const openOut = useCallback((byKey: boolean) => {
    if (motion.current || busy.current) return;
    if (!byKey) setKeyed(false);
    if (now.current.using) return;
    now.current.using = true;
    // From wherever it had got to by itself.
    const frame = page.current;
    if (frame && nod.current?.playState === "running") {
      const { translate } = getComputedStyle(frame);
      nod.current.cancel();
      frame.animate([{ translate }, { translate: "0px" }], { duration: OPEN_MS, easing: EASE });
    }
    flushSync(() => { setUsing(true); setKeyed(byKey); });
    if (byKey) button.current?.focus({ preventScroll: true });
    if (window.innerWidth >= 768) onCover(true);
    body.current?.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
    void fit(true);
  }, [body, fit, onCover]);
  useEffect(() => () => onCover(false), [onCover]);

  // The live page: asked for only once the back is up, and gone as soon as it is not.
  const showing = side === "back" && !turning;
  useEffect(() => {
    const { run, runPhone = NARROW } = back;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!showing || !run || saver) return;
    const gone = new AbortController();
    const timer = window.setTimeout(() => { gone.abort(); setLayout(0); }, PATIENCE);
    const loaded = () => {
      window.clearTimeout(timer);
      // Its first drawing comes a moment after it has loaded.
      window.setTimeout(() => { if (!gone.signal.aborted) setLive(true); }, 600);
    };
    // A frame that cannot reach its page still says it has loaded, and shows the browser's own error. So ask first.
    fetch(run, { mode: "no-cors", credentials: "omit", signal: gone.signal }).then(() => {
      if (gone.signal.aborted) return;
      flushSync(() => setLayout(onPhone() ? runPhone : WIDE));
      page.current?.addEventListener("load", loaded, { once: true });
      if (page.current) page.current.src = run;
    }).catch(() => {});
    return () => { gone.abort(); window.clearTimeout(timer); setLayout(0); setLive(false); };
  }, [back, showing]);

  // It moves once by itself, down a little and back, so nobody takes it for a second picture.
  useEffect(() => {
    if (!live || calm()) return;
    const timer = window.setTimeout(() => {
      const frame = page.current, sheet = over.current;
      if (!frame || !sheet || now.current.using) return;
      const down = { translate: `0 ${-Math.round(sheet.offsetHeight * NOD)}px` }, up = { translate: "0 0" };
      nod.current = frame.animate([{ ...up, easing: "cubic-bezier(.45,0,.2,1)" }, { ...down, offset: 0.42 }, { ...down, offset: 0.52, easing: "cubic-bezier(.45,0,.2,1)" }, up], NOD_MS);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [live]);

  // The keyboard passes the live page by until it has been asked for. A page that takes the focus for itself,
  // as the planner does when it loads, has to give it back. Looked for rather than listened for: the browser
  // does not always say so, and keeps sending the keys there if the focus is taken back in the same moment.
  const before = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!layout || (using && !keyed)) return;
    const look = window.setInterval(() => {
      const on = document.activeElement;
      if (on !== page.current) { if (on instanceof HTMLElement) before.current = on; return; }
      before.current?.focus({ preventScroll: true });
    }, 100);
    return () => window.clearInterval(look);
  }, [layout, using, keyed]);

  /** Just landed on the back: on a phone it opens out at once, or the page would be cut through its first lines. */
  const grow = useCallback(() => {
    if (!back.run || !onPhone()) return;
    now.current.tall = true;
    setTall(true);
    void fit(true);
  }, [back, fit]);

  const land = useCallback((to: 0 | 1) => {
    const moved = motion.current;
    if (!moved) return;
    const next = to ? (now.current.side === "front" ? "back" : "front") : now.current.side;
    flushSync(() => { setSide(next); setTowards(next); setTurning(false); });
    moved.sheet.remove();
    motion.current = null;
    if (to && next === "back") grow();
  }, [grow]);

  const settle = useCallback((to: 0 | 1) => {
    const moved = motion.current;
    if (!moved) return;
    moved.to = to;
    moved.held = false;
    cancelAnimationFrame(moved.frame);
    const other = now.current.side === "front" ? "back" : "front";
    setTowards(to ? other : now.current.side);
    let last = 0;
    const step = (time: number) => {
      const passed = last ? Math.min(40, time - last) : 0;
      last = time;
      moved.at = clamp(moved.at + ((to ? 1 : -1) * passed) / TURN_MS);
      moved.sheet.pose(moved.at, moved.way);
      if (moved.at === to) land(to);
      else moved.frame = requestAnimationFrame(step);
    };
    moved.frame = requestAnimationFrame(step);
  }, [land]);

  /** Cuts the sheet up and puts it in place of the flat pictures. */
  const lift = useCallback((way: 1 | -1) => {
    const host = over.current, rear = flat.current;
    const front = stage.current?.firstElementChild?.firstElementChild;
    if (!host || !front || !rear || motion.current) return false;
    const [seen, unseen] = now.current.side === "front" ? [front, rear] : [rear, front];
    const sheet = bend(host, seen, unseen);
    sheet.pose(0, way);
    const moved = { sheet, at: 0, way, to: 1 as 0 | 1, frame: 0, held: true };
    motion.current = moved;
    return sheet.ready.then(() => {
      if (motion.current !== moved || !alive.current) return false;
      sheet.pose(moved.at, way);
      sheet.show();
      flushSync(() => setTurning(true));
      return true;
    });
  }, [stage]);

  const press = async () => {
    const moved = motion.current;
    if (moved) { if (!moved.held) settle(moved.to ? 0 : 1); return; }
    if (busy.current) return;
    busy.current = true;
    const next = now.current.side === "front" ? "back" : "front";
    setTowards(next);
    // Left scrolled or on another page, it fades to its first picture before anything bends. Its owner's page cannot be cut into strips.
    const frame = next === "front" ? page.current : null;
    const faded = frame?.animate([{ opacity: getComputedStyle(frame).opacity }, { opacity: 0 }], { duration: calm() ? 0 : 280, easing: "ease-out", fill: "forwards" })
      .finished.catch(() => {});
    if (now.current.using || now.current.tall) {
      now.current.using = now.current.tall = false;
      // Drawn at once: the front needs its height back before it is measured.
      flushSync(() => { setUsing(false); setKeyed(false); setTall(false); onCover(false); });
      await fit(true);
    }
    await faded;
    if (!alive.current) return;
    if (calm()) {
      if (next === "back") flushSync(() => setSide(next));
      await over.current?.animate([{ opacity: next === "back" ? 0 : 1 }, { opacity: next === "back" ? 1 : 0 }], 150).finished.catch(() => {});
      if (alive.current && next === "front") flushSync(() => setSide(next));
      busy.current = false;
      if (alive.current && next === "back") grow();
      return;
    }
    const up = await lift(next === "back" ? -1 : 1);
    busy.current = false;
    if (up) settle(1);
  };

  // Dragging the picture sideways turns it too. Up and down is still the page's.
  useEffect(() => {
    const host = stage.current?.parentElement;
    if (!host) return;
    let drag: { id: number; x: number; y: number; from: number; last: number; time: number; speed: number; up: boolean } | null = null;
    const down = (e: PointerEvent) => {
      const on = e.target as Element;
      if (drag || motion.current || busy.current || now.current.using || now.current.tall || e.button || !e.isPrimary || calm() || on.closest("button")) return;
      // The edge of a phone's screen is its own way back.
      if (e.pointerType === "touch" && (e.clientX < 24 || e.clientX > window.innerWidth - 24)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, last: e.clientX, time: e.timeStamp, speed: 0, up: false };
    };
    const move = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return;
      const by = e.clientX - drag.x;
      if (!drag.up) {
        if (Math.hypot(by, e.clientY - drag.y) < 8) return;
        if (Math.abs(by) < Math.abs(e.clientY - drag.y)) { drag = null; return; }
        drag.up = true;
        drag.from = e.clientX;
        host.setPointerCapture(e.pointerId);
        void lift(by < 0 ? -1 : 1);
      }
      const moved = motion.current;
      if (!moved) return;
      drag.speed = (e.clientX - drag.last) / Math.max(1, e.timeStamp - drag.time);
      drag.last = e.clientX;
      drag.time = e.timeStamp;
      moved.at = clamp(((e.clientX - drag.from) * moved.way) / (host.clientWidth * 0.85));
      moved.sheet.pose(moved.at, moved.way);
    };
    const up = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return;
      const was = drag, moved = motion.current;
      drag = null;
      if (!was.up || !moved) return;
      // The end of a drag is not a press on the picture.
      const stop = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener("click", stop, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 60);
      const pace = e.timeStamp - was.time < 80 ? was.speed * moved.way : 0;
      const to = moved.at + (pace * 140) / host.clientWidth > 0.5 ? 1 : 0;
      void moved.sheet.ready.then(() => { if (motion.current === moved) settle(to); });
    };
    const still = (e: Event) => e.preventDefault();
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("dragstart", still);
    return () => {
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("dragstart", still);
    };
  }, [stage, lift, settle]);

  return (
    <>
      {/* First, so the keyboard reaches the way back before the live page. */}
      <div className={styles.row}>
        <button ref={button} type="button" data-to={towards === "back" ? "front" : "back"} onClick={() => void press()}>{towards === "back" ? "turn back" : back.run ? "try it" : "turn over"}</button>
      </div>
      <div ref={over} className={styles.over} data-side={side} data-turning={turning} data-using={using}>
        <div
          className={styles.back}
          inert={!showing}
          // No key pressed in the live page reaches this window, Escape included. So once the mouse has left it, the keys come back.
          onPointerLeave={(e) => { if (e.pointerType === "mouse" && page.current && document.activeElement === page.current) button.current?.focus({ preventScroll: true }); }}
        >
          <div ref={flat} className={styles.flat}>
            {back.facts ? (
              <div className={styles.facts}>{back.facts.map((fact) => <p key={fact}>{fact}</p>)}</div>
            ) : (
              <picture>
                {back.phone && <source media="(max-width: 767px)" srcSet={back.phone} />}
                {/* A plain picture: already cut to size, and copied into the strips. */}
                <img src={back.picture} alt={back.alt} draggable={false} />
              </picture>
            )}
          </div>
          {layout > 0 && (
            <iframe
              ref={page}
              title={name}
              sandbox="allow-scripts allow-same-origin allow-popups"
              className={styles.page}
              data-live={live}
              tabIndex={-1}
              inert={!using || keyed}
            />
          )}
          {/* Until it is pressed, a swipe over the live page still moves the project. */}
          {live && (!using || keyed) && <button type="button" tabIndex={keyed ? -1 : undefined} className={styles.cover} onClick={(e) => openOut(e.detail === 0)} aria-label={`Use the live ${name} page`} />}
          {/* Past the end of the live page the focus would leave the window, if nothing else in it can be reached. */}
          {using && !keyed && covered && <span tabIndex={0} data-past-end onFocus={() => button.current?.focus()} />}
        </div>
      </div>
    </>
  );
}
