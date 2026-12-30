"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { holdPebble } from "@/components/brand/holdPebble";
import { UPGRADES } from "@/lib/upgrades";
import { FRAGMENT, VERTEX } from "./lightRoom.glsl";
import styles from "./LightRoom.module.css";

const FOLDER = "/projects/3d-rendering/light";
/** The four pictures: the first two are "day". */
const PARTS = ["sky", "sun", "track", "shelf"] as const;
const LIGHTS = ["day", "track", "shelves"] as const;
/** Each light from 0 to 1, in the order of LIGHTS. */
export type Levels = [number, number, number];
const CONTACT = "/contact?what=renders";
const FULL: Levels = [1, 1, 1];
const SAVED = { width: 1920, height: 1080 };

/** What bake.py and develop.mjs wrote down about the pictures. */
interface Notes {
  peaks: Record<(typeof PARTS)[number], number>;
  look: [steps: number, k: number, l: number];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** A lamp turned down: dimmer as the eye sees it, and redder, like a real one. */
const lamp = (x: number) => {
  const t = ramp(0, 1, x);
  return [1, mix(0.5, 1, t), mix(0.2, 1, t)].map((tint) => tint * x ** 2.2);
};
/** The sky goes first and leaves the sun, low and warm, so the middle of the slider is an evening. */
const sunlight = (x: number) => {
  const t = ramp(0.12, 1, x);
  // Low, it comes straight in at the door, so it is stronger on the shelves than at midday.
  const strength = ramp(0.03, 0.42, x) * mix(1.9, 1, ramp(0.4, 1, x));
  return [1, mix(0.5, 1, t), mix(0.16, 1, t)].map((tint) => tint * strength);
};
/** Never quite nothing: a night outside is dark blue, not black. */
const skylight = (x: number) => {
  const t = ramp(0, 0.85, x);
  return [mix(0.55, 1, t), mix(0.7, 1, t), mix(1.1, 1, t)].map((tint) => tint * mix(0.18, 1, x ** 1.8));
};
/**
 * The light in the room at these levels: sky, sun, track, shelf and `wall`. The
 * render has a strip under one shelf only, too little to see by, so as the room
 * darkens `wall` lights the rest of the stock with it (the track's own light,
 * kept to the shelves). With everything on it is nothing.
 */
const lightsAt = ([day, track, shelves]: Levels) => {
  const strip = lamp(shelves);
  const dark = (1 - lamp(track)[0]) * (1 - 0.8 * day);
  return [skylight(day), sunlight(day), lamp(track), strip, strip.map((c) => c * 0.8 * dark)];
};
/** About how bright that is to look at. */
const brightness = ([sky, sun, track, , wall]: number[][]) => 0.42 * sky[1] + 0.2 * sun[1] + 0.55 * track[1] + 0.35 * wall[1] + 0.03;
const FULL_BRIGHTNESS = brightness(lightsAt([1, 1, 1]));
/** The lens opens as the room darkens, as a camera's would. */
const exposed = (levels: Levels) => {
  const all = lightsAt(levels);
  // And at midday with the lamps off it is set for the room, not the street, so noon looks like noon.
  const noon = 1 + 2.1 * ramp(0.4, 1, levels[0]) * (1 - lamp(levels[1])[0]);
  const open = Math.min(2.4, (FULL_BRIGHTNESS / brightness(all)) ** 0.45) * noon;
  return all.map((light) => light.map((c) => c * open));
};

/** Where on the picture each light is taken hold of, from 0 to 1 across and down. */
function lightAt(x: number, y: number): number | null {
  if (y < 0.22) return x < 0.64 ? 1 : null;
  if (x < 0.34) return 0;
  return x > 0.42 && x < 0.92 ? 2 : null;
}

/** A knob for each light, on the picture: where it is at nothing and at full, and how far down. The track's runs along its rail. */
const KNOBS: { y: [number, number]; from: number; to: number }[] = [
  { y: [0.5, 0.5], from: 0.05, to: 0.3 },
  { y: [0.115, 0.032], from: 0.283, to: 0.44 },
  { y: [0.58, 0.58], from: 0.46, to: 0.9 },
];

/** The opening show: when, then the three lights. */
const SHOW: [ms: number, ...Levels][] = [
  [0, 1, 1, 1],
  [1000, 0.32, 0.3, 0.8],
  [1150, 0.32, 0.3, 0.8],
  [2150, 0.28, 1, 1],
  [2750, 0.28, 1, 1],
  [4000, 1, 1, 1],
];
/** Once in a visit. */
let shown = false;

async function picture(name: string, signal: AbortSignal) {
  const image = new Image();
  image.src = `${FOLDER}/${name}`;
  await image.decode();
  signal.throwIfAborted();
  return image;
}

/** The picture, drawn from its lights. Null if this browser cannot. */
function painter(canvas: HTMLCanvasElement, notes: Notes, images: HTMLImageElement[]) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  images.forEach((image, unit) => {
    const look = unit === PARTS.length;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    if (!look) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, look ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, look ? "look" : PARTS[unit]), unit);
  });
  gl.uniform3fv(gl.getUniformLocation(program, "scale"), notes.look);
  const gain = gl.getUniformLocation(program, "gain"), shelving = gl.getUniformLocation(program, "wall");
  return (width: number, height: number, levels: Levels) => {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    const lights = exposed(levels);
    gl.uniform3fv(gain, PARTS.flatMap((part, i) => lights[i].map((c) => c * notes.peaks[part])));
    gl.uniform3fv(shelving, lights[PARTS.length].map((c) => c * notes.peaks.track));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

interface Props {
  /** Press on the picture without moving: the full size view, as on every other slide. */
  onOpen: () => void;
  /** No lights here, for whatever reason: the slide goes back to being a picture. */
  onOff: () => void;
  /** Their light, kept while they look at another slide. */
  kept: RefObject<Levels | null>;
  /** The picture as they have lit it, or null while it is as rendered. */
  snapshot: RefObject<(() => string | null) | null>;
}

/**
 * The render of the sports shop with its lights in the visitor's hands. Lies over
 * the finished picture, which stays up until this can draw exactly the same one.
 */
export function LightRoom({ onOpen, onOff, kept, snapshot }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const room = useRef<{ go: (to: Levels, now?: boolean) => void; at: () => Levels; save: () => void } | null>(null);
  const [live, setLive] = useState(false);
  const [levels, setLevels] = useState<Levels>(FULL);
  // Once a light has been moved on the picture itself, the knobs have said what they had to.
  const [learnt, setLearnt] = useState(false);
  const off = useRef(onOff);
  useEffect(() => { off.current = onOff; }, [onOff]);

  // Two 3D pictures never run together.
  useEffect(() => holdPebble(), []);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const gone = new AbortController();
    const { signal } = gone;
    const canvas = document.createElement("canvas");
    let paint: ReturnType<typeof painter> = null;
    let frame = 0, last = 0, timer = 0;

    const start = async () => {
      const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      if (saver || !window.WebGL2RenderingContext) throw new Error("no lights");
      // The finished picture first, always.
      const finished = host.parentElement?.querySelector("img");
      await finished?.decode().catch(() => {});
      // A phone never shows more than the small set holds, whichever way up it is.
      const sharp = Math.min(window.screen.width, window.screen.height) < 640 ? 1280 : 1920;
      const [notes, ...images] = await Promise.all([
        fetch(`${FOLDER}/peaks.json`, { signal }).then((r) => { if (!r.ok) throw new Error("no notes"); return r.json() as Promise<Notes>; }),
        ...PARTS.map((part) => picture(`${part}-${sharp}.avif`, signal)),
        picture("look.webp", signal),
      ]);
      signal.throwIfAborted();
      paint = painter(canvas, notes, images);
      if (!paint) throw new Error("no WebGL2");

      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      let now: Levels = [...FULL], target: Levels = [...FULL], playing = 0;
      const draw = () => {
        const width = Math.min(sharp, Math.round(host.clientWidth * window.devicePixelRatio));
        if (width) paint?.(width, Math.round((width * 9) / 16), now);
      };
      const wake = () => { if (!frame) { last = 0; frame = requestAnimationFrame(step); } };
      const step = (time: number) => {
        frame = 0;
        const passed = last ? Math.min(time - last, 50) : 16;
        last = time;
        if (playing) {
          const at = time - playing;
          const next = SHOW.findIndex(([ms]) => ms > at);
          if (next < 0) { playing = 0; now = [...FULL]; }
          else {
            const [from, ...a] = SHOW[Math.max(0, next - 1)], [to, ...b] = SHOW[next];
            now = a.map((v, i) => mix(v, b[i], ramp(from, to, at))) as Levels;
          }
          target = [...now];
          setLevels(target);
        } else {
          // A lamp takes about a quarter of a second to follow.
          const share = still.matches ? 1 : 1 - Math.exp(-passed / 70);
          now = now.map((v, i) => (Math.abs(target[i] - v) < 0.002 ? target[i] : mix(v, target[i], share))) as Levels;
        }
        draw();
        if (playing || now.some((v, i) => v !== target[i])) frame = requestAnimationFrame(step);
      };
      const go = (to: Levels) => { playing = 0; target = to; setLevels(to); wake(); };
      const finish = () => { if (playing) go([...FULL]); };
      const rest = () => target.every((v) => v === 1);
      /** Drawn at full size and read in the same moment, then put back. */
      const large = <T,>(read: () => T) => {
        paint?.(SAVED.width, SAVED.height, target);
        const result = read();
        draw();
        return result;
      };

      room.current = {
        go,
        at: () => target,
        save: () => large(() => canvas.toBlob((blob) => { if (blob) void hand(blob); }, "image/jpeg", 0.93)),
      };
      snapshot.current = () => (rest() ? null : large(() => canvas.toDataURL("image/jpeg", 0.93)));
      canvas.addEventListener("webglcontextlost", () => { window.clearTimeout(timer); snapshot.current = null; if (!signal.aborted) off.current(); }, { signal });
      for (const kind of ["pointerdown", "keydown", "wheel"]) window.addEventListener(kind, finish, { signal, capture: true, passive: true });
      const sized = new ResizeObserver(draw);
      sized.observe(host);
      signal.addEventListener("abort", () => sized.disconnect());
      draw();
      host.prepend(canvas);
      setLive(true);

      if (kept.current) go(kept.current);
      else if (!shown && !still.matches) {
        timer = window.setTimeout(() => {
          if (!rest() || document.hidden) return;
          shown = true;
          playing = performance.now();
          wake();
        }, 700);
        // A touch before it begins stops it too.
        const never = () => { shown = true; window.clearTimeout(timer); };
        for (const kind of ["pointerdown", "keydown", "wheel"]) window.addEventListener(kind, never, { signal, capture: true, passive: true });
      }
    };
    start().catch(() => { if (!signal.aborted) off.current(); });

    return () => {
      gone.abort();
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      room.current = null;
      // Their picture outlasts the lamps, for the full size view when it steps past this slide and back.
      const theirs = snapshot.current?.();
      snapshot.current = theirs ? () => theirs : null;
      canvas.remove();
      // Hands the graphics back at once. Browsers allow only a few of these.
      if (paint) canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [kept, snapshot]);

  const set = (light: number, to: number) => {
    if (!room.current) return;
    const next = [...room.current.at()] as Levels;
    next[light] = Math.min(1, Math.max(0, to));
    kept.current = next;
    room.current.go(next);
  };

  const held = useRef<{ pointer: number; x: number; y: number; light: number | null; from: number; moved: boolean } | null>(null);
  const spot = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - left) / width, y: (e.clientY - top) / height, width };
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    const was = held.current;
    if (was?.pointer !== e.pointerId) return;
    held.current = null;
    if (e.type === "pointerup" && !was.moved) onOpen();
  };

  return (
    <>
      <div
        ref={box}
        className={styles.room}
        data-live={live}
        onPointerDown={(e) => {
          if (e.button !== 0 || held.current) return;
          const { x, y } = spot(e);
          // The edge of a phone's screen is its own way back.
          const light = e.pointerType === "touch" && e.clientX < 24 ? null : lightAt(x, y);
          held.current = { pointer: e.pointerId, x, y, light, from: light === null ? 0 : room.current?.at()[light] ?? 1, moved: false };
        }}
        onPointerMove={(e) => {
          const { x, y, width } = spot(e);
          const drag = held.current;
          if (!drag) {
            const over = lightAt(x, y);
            e.currentTarget.dataset.over = over === null ? "" : LIGHTS[over];
            return;
          }
          if (drag.pointer !== e.pointerId) return;
          const by = x - drag.x;
          if (!drag.moved) {
            if (Math.hypot(by, y - drag.y) * width < 7) return;
            drag.moved = true;
            if (drag.light !== null) setLearnt(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (drag.light === null) return;
          // The knob stays under the finger, or gets there sooner where the edge is nearer.
          const { from, to } = KNOBS[drag.light];
          const span = Math.min(to - from, Math.max(72 / width, by < 0 ? drag.x : 1 - drag.x));
          set(drag.light, drag.from + by / span);
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className={styles.knobs} data-learnt={learnt} aria-hidden="true">
          {KNOBS.map(({ y, from, to }, i) => (
            <i key={LIGHTS[i]} style={{ top: `${mix(y[0], y[1], levels[i]) * 100}%`, left: `${mix(from, to, levels[i]) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className={styles.controls} data-live={live}>
        <div className={styles.lights} role="group" aria-label="lights">
          {LIGHTS.map((name, i) => {
            const at = Math.round(levels[i] * 20) * 5;
            return (
              <label key={name} className={styles.light}>
                <span>{name}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={at}
                  disabled={!live}
                  aria-valuetext={`${at}%`}
                  style={{ "--at": at / 100 } as React.CSSProperties}
                  onChange={(e) => set(i, Number(e.target.value) / 100)}
                />
              </label>
            );
          })}
        </div>
        <div className={styles.ends}>
          <button type="button" disabled={!live} aria-label="save picture" onClick={() => room.current?.save()}>save</button>
          {/* A plain link: a soft move to another page would leave this window up on top of it.
              With `turn` on, every project has this link beside its live one. */}
          {!UPGRADES.turn && <a href={CONTACT}>contact</a>}
        </div>
      </div>
    </>
  );
}

/** Theirs to keep: the share menu where a finger is, a file everywhere else. */
async function hand(blob: Blob) {
  const file = new File([blob], "sports-shop.jpg", { type: blob.type });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
