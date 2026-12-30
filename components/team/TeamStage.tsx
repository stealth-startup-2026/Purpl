'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import type { WebGLRenderer } from 'three';
import { ArrowUpRight, Linkedin } from 'lucide-react';
import { stepModelRotation } from '@/components/brand/modelRotation';
import { YAW_PER_PIXEL, PITCH_PER_PIXEL, nearestTurn, softLimit } from './headRotation';
import styles from './TeamStage.module.css';

export type Member = { head: 'violet' | 'jaden' | 'kevin'; name: string; href: string };

/** Where each head looks at rest: the outer two turn in towards the middle. */
const REST = { violet: 0.32, jaden: -0.14, kevin: -0.38 };
const REST_PITCH = 0.03;
const SWAY = 0.09;

type Turn = { yaw: number; pitch: number; yawSpeed: number; pitchSpeed: number };
type Grab = { index: number; pointer: number; x: number; y: number; yaw: number; pitch: number; toYaw: number; toPitch: number };

/**
 * The team in equal thirds: a low poly head you can turn, over that person's
 * LinkedIn. One canvas spans all three, drawn a third at a time. Letting go of
 * a head springs it back to where it was looking.
 */
export function TeamStage({ team }: { team: Member[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const turns = useRef<Turn[]>(team.map(({ head }) => ({ yaw: REST[head], pitch: REST_PITCH, yawSpeed: 0, pitchSpeed: 0 })));
  const grab = useRef<Grab | null>(null);

  useEffect(() => {
    const element = canvas.current;
    const root = stage.current;
    if (!element || !root) return;
    let cancelled = false;
    let cleanUp = () => {};

    void Promise.all([import('three'), import('./heads')]).then(([THREE, heads]) => {
      if (cancelled) return;
      let renderer: WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: true });
      } catch {
        root.dataset.state = 'unavailable';
        return;
      }
      const pixelRatio = () => Math.min(window.devicePixelRatio, 2);
      renderer.setPixelRatio(pixelRatio());
      const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
      camera.position.set(0, 0.02, 8.5);
      camera.lookAt(0, -0.12, 0);
      const people = team.map(({ head }) => {
        const scene = new THREE.Scene();
        const model = heads[head]();
        scene.add(model);
        return { scene, model };
      });

      const still = window.matchMedia('(prefers-reduced-motion: reduce)');
      let width = 0, height = 0, frame = 0, last = 0;

      const draw = (now: number) => {
        frame = requestAnimationFrame(draw);
        const elapsed = last ? (now - last) / 1000 : 0;
        last = now;
        const cell = width / team.length;
        // Moving to a sharper screen may not change the canvas's size.
        if (renderer.getPixelRatio() !== pixelRatio()) renderer.setPixelRatio(pixelRatio());
        // Set every time: it is forgotten if the browser takes the graphics
        // context back, and each head would then wipe the ones before it.
        renderer.setScissorTest(true);
        people.forEach(({ scene, model }, index) => {
          const turn = turns.current[index];
          const held = grab.current?.index === index ? grab.current : null;
          const home = REST[team[index].head] + (still.matches ? 0 : Math.sin(now / 1500 + index * 2.1) * SWAY);
          const toYaw = held?.toYaw ?? home, toPitch = held?.toPitch ?? REST_PITCH;
          if (still.matches) {
            Object.assign(turn, { yaw: toYaw, pitch: toPitch, yawSpeed: 0, pitchSpeed: 0 });
          } else {
            const yaw = stepModelRotation(turn.yaw, turn.yawSpeed, toYaw, elapsed, !!held);
            const pitch = stepModelRotation(turn.pitch, turn.pitchSpeed, toPitch, elapsed, !!held);
            Object.assign(turn, { yaw: yaw.angle, yawSpeed: yaw.velocity, pitch: pitch.angle, pitchSpeed: pitch.velocity });
          }
          model.rotation.set(turn.pitch, turn.yaw, 0);
          renderer.setViewport(cell * index, 0, cell, height);
          renderer.setScissor(cell * index, 0, cell, height);
          renderer.render(scene, camera);
        });
        root.dataset.state = 'ready';
      };
      const resize = () => {
        width = element.clientWidth;
        height = element.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / team.length / height;
        camera.updateProjectionMatrix();
      };
      const sized = new ResizeObserver(resize);
      sized.observe(element);
      resize();
      // Nothing is drawn while the heads are off screen.
      const seen = new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(frame);
        last = 0;
        if (entry.isIntersecting) frame = requestAnimationFrame(draw);
      });
      seen.observe(element);

      cleanUp = () => {
        cancelAnimationFrame(frame);
        sized.disconnect();
        seen.disconnect();
        people.forEach(({ model }) => model.traverse(part => {
          if (!(part instanceof THREE.Mesh)) return;
          part.geometry.dispose();
          part.material.map?.dispose();
          part.material.dispose();
        }));
        renderer.dispose();
        // Give the context up, unless React is only rerunning this on the same canvas.
        if (!element.isConnected) renderer.forceContextLoss();
      };
    }).catch(() => { root.dataset.state = 'unavailable'; });

    return () => {
      cancelled = true;
      cleanUp();
    };
  }, [team]);

  const start = (index: number) => (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || grab.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { yaw, pitch } = turns.current[index];
    grab.current = { index, pointer: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, toYaw: yaw, toPitch: pitch };
    event.currentTarget.dataset.held = '';
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = grab.current;
    if (!held || held.pointer !== event.pointerId) return;
    held.toYaw = held.yaw + (event.clientX - held.x) * YAW_PER_PIXEL;
    held.toPitch = softLimit(held.pitch + (event.clientY - held.y) * PITCH_PER_PIXEL);
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const held = grab.current;
    if (!held || held.pointer !== event.pointerId) return;
    const turn = turns.current[held.index];
    // After a full spin, go home the short way round.
    turn.yaw = nearestTurn(turn.yaw, REST[team[held.index].head]);
    grab.current = null;
    delete event.currentTarget.dataset.held;
  };

  return (
    <div ref={stage} className={styles.stage} data-state="loading">
      {team.map(({ head, name, href }, index) => (
        <div key={name} className={styles.member} data-head={head}>
          <div
            className={styles.art}
            role="img"
            aria-label={`Low poly 3D model of ${name}`}
            onPointerDown={start(index)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onLostPointerCapture={end}
          />
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name} on LinkedIn`} className={styles.link}>
            <Linkedin className={styles.icon} size={20} strokeWidth={1.6} aria-hidden="true" />
            <span className={styles.copy}><strong>{name}</strong><small>LinkedIn</small></span>
            <ArrowUpRight className={styles.arrow} size={20} strokeWidth={1.4} aria-hidden="true" />
          </a>
        </div>
      ))}
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
    </div>
  );
}
