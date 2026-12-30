'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { YAW_PER_PIXEL } from '@/components/team/headRotation';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

export type Picture<Answer> = {
  scene: Scene;
  /** Called on every change of size. The canvas can be wider than its box: `shown` is the shape of what can be seen at full height. */
  camera: (aspect: number, shown?: number) => Camera;
  /** New answers. Set targets here; jump straight to them when `still` is true. */
  set: (answer: Answer, still: boolean) => void;
  /** Move things on. Return true while anything is still moving. */
  step?: (seconds: number) => boolean;
  /** Turned by hand, in radians from rest. Null lets go. */
  turn?: (by: number | null, still: boolean) => void;
  /** The box has got shorter: its shape, across over down, and how far it has shrunk, 0 at full height to 1 at its shortest. Shape 0 when it is tall again. */
  near?: (shape: number, by?: number) => void;
  /** A quiet moment: start one small thing. False if there is nothing to do. */
  idle?: () => boolean;
  dispose?: () => void;
};

/** Frees the shapes, materials and textures under an object that is being thrown away. */
export function disposeUnder(root: Object3D) {
  root.traverse(part => {
    const mesh = part as Object3D & { geometry?: { dispose(): void }; material?: { map?: { dispose(): void } | null; dispose(): void } };
    mesh.geometry?.dispose();
    mesh.material?.map?.dispose();
    mesh.material?.dispose();
  });
}

/** The site's real Inter, for lettering on a canvas. next/font gives it a made up family name. */
export async function siteFont(weight = 500) {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-inter').trim()
    || getComputedStyle(document.body).getPropertyValue('--font-inter').trim() || 'sans-serif';
  try { await document.fonts.load(`${weight} 40px ${family}`); } catch { /* the fallback font will do */ }
  return family;
}

/** Seconds between small idle moments, and how long after the last touch or key they stop. */
const QUIET = [6, 9] as const, ASLEEP = 20;

/**
 * One small 3D picture that follows the answers. It loads after the form works,
 * draws only while something moves and only on screen, and never touches the
 * form if it fails: `live` stays false and the still underneath stays up.
 *
 * `load` must be a stable function (defined outside the component) that imports
 * its own scene. `answer` must keep its identity until it changes.
 */
export function usePicture<Answer>(load: () => Promise<Picture<Answer>>, answer: Answer) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(answer);
  const refresh = useRef<(() => void) | null>(null);
  const hand = useRef<((by: number | null) => void) | null>(null);
  const close = useRef<[number, number]>([0, 0]);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let cancelled = false;
    let cleanUp = () => {};
    const start = async () => {
      // Asked for here, not by three: without WebGL nothing more is downloaded and three logs no errors.
      const context = element.getContext('webgl2', { alpha: true, antialias: true });
      if (!context) return;
      const THREE = await import('three');
      if (cancelled) return;
      const renderer: WebGLRenderer = new THREE.WebGLRenderer({ canvas: element, context, antialias: true, alpha: true });
      let picture: Picture<Answer>;
      try { picture = await load(); } catch (error) { renderer.dispose(); throw error; }
      const discard = () => { picture.dispose?.(); disposeUnder(picture.scene); renderer.dispose(); };
      if (cancelled) return discard();

      // A phone's screen is three times as fine, and so is the type beside this. Three is too slow to move at, so it moves at two and is drawn once more, sharp, when it stops.
      const quick = Math.min(window.devicePixelRatio, 2), fine = Math.min(window.devicePixelRatio, window.matchMedia('(max-width: 860px)').matches ? 3 : 2);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      let sharpen = 0;
      const sharp = (on: boolean) => { const ratio = on || reduced.matches ? fine : quick; if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio); };
      sharp(false);
      let camera: Camera | null = null, frame = 0, last = 0, seen = false, stale = true, lost = false, timer = 0, touched = performance.now(), first = true;
      const awake = () => performance.now() - touched < (ASLEEP - 2) * 1000;
      /** Nothing is drawn while this waits, and once the visitor has gone quiet it stops asking. */
      const wait = () => {
        if (timer || reduced.matches || !seen || !awake()) return;
        const seconds = first ? 3.5 : QUIET[0] + Math.random() * (QUIET[1] - QUIET[0]);
        first = false;
        timer = window.setTimeout(() => {
          timer = 0;
          if (!frame && seen && !lost && !document.hidden && awake() && picture.idle?.()) wake();
          else wait();
        }, seconds * 1000);
      };
      const stir = () => { touched = performance.now(); if (!frame) wait(); };
      const wake = () => { if (!frame && seen && !lost) { last = 0; frame = requestAnimationFrame(draw); } };
      const draw = (now: number) => {
        frame = 0;
        if (!camera || lost) return;
        // A change made while off screen waits, then plays when the picture is back.
        if (stale) { picture.near?.(...close.current); picture.set(latest.current, reduced.matches); stale = false; }
        window.clearTimeout(sharpen);
        sharp(false);
        const moving = picture.step?.(last ? Math.min((now - last) / 1000, 0.05) : 1 / 60) ?? false;
        last = now;
        renderer.render(picture.scene, camera);
        setLive(true);
        if (moving && seen) frame = requestAnimationFrame(draw);
        else if (!moving) {
          wait();
          if (fine > quick) sharpen = window.setTimeout(() => { if (frame || lost || !camera) return; sharp(true); renderer.render(picture.scene, camera); }, 250);
        }
      };
      const resize = () => {
        const { clientWidth: width, clientHeight: height } = element;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera = picture.camera(width / height, (element.parentElement?.clientWidth ?? width) / height);
        // Resizing wipes the canvas. Redraw at once, in case too little of it shows to wake the loop.
        if (!lost) renderer.render(picture.scene, camera);
        wake();
      };
      const sized = new ResizeObserver(resize);
      sized.observe(element);
      const watched = new IntersectionObserver(([entry]) => { seen = entry.intersectionRatio >= 0.15; wake(); }, { threshold: [0, 0.15] });
      // The box around it, because the canvas can be wider than its box shows.
      watched.observe(element.parentElement ?? element);
      // The still comes back if the graphics are taken away.
      const lose = (event: Event) => { event.preventDefault(); lost = true; cancelAnimationFrame(frame); frame = 0; setLive(false); };
      const restore = () => { lost = false; wake(); };
      element.addEventListener('webglcontextlost', lose);
      element.addEventListener('webglcontextrestored', restore);
      refresh.current = () => { stale = true; window.clearTimeout(timer); timer = 0; wake(); };
      hand.current = by => { picture.turn?.(by, reduced.matches); wake(); };
      window.addEventListener('pointerdown', stir);
      window.addEventListener('keydown', stir);

      cleanUp = () => {
        refresh.current = hand.current = null;
        window.clearTimeout(sharpen);
        window.clearTimeout(timer);
        window.removeEventListener('pointerdown', stir);
        window.removeEventListener('keydown', stir);
        cancelAnimationFrame(frame);
        sized.disconnect();
        watched.disconnect();
        element.removeEventListener('webglcontextlost', lose);
        element.removeEventListener('webglcontextrestored', restore);
        discard();
      };
    };
    start().catch(() => { /* the still stays */ });
    return () => { cancelled = true; cleanUp(); };
  }, [load]);

  useEffect(() => {
    latest.current = answer;
    refresh.current?.();
  }, [answer]);

  /** Say when the box gets shorter, what shape it is and how far it has shrunk, and when it is tall again. */
  const near = useCallback((shape: number, by = 1) => { if (close.current[0] !== shape || close.current[1] !== by) { close.current = [shape, by]; refresh.current?.(); } }, []);
  /** Spread on the box: a sideways drag turns what is in it. Up and down still scrolls the page (`touch-action: pan-y`). */
  const drag = useMemo(() => {
    let held: { pointer: number; x: number } | null = null;
    const end = (event: PointerEvent<HTMLElement>) => {
      if (held?.pointer !== event.pointerId) return;
      held = null;
      delete event.currentTarget.dataset.held;
      hand.current?.(null);
    };
    return {
      // Keeps the focus, and with it the keyboard, on the blank being filled.
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || held || !hand.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.held = '';
        held = { pointer: event.pointerId, x: event.clientX };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => { if (held?.pointer === event.pointerId) hand.current?.((event.clientX - held.x) * YAW_PER_PIXEL); },
      onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
    };
  }, []);
  return { canvas, live, near, drag };
}
