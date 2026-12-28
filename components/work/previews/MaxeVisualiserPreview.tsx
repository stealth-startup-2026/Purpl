"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./MaxeVisualiserPreview.module.css";

/*
 * Preview tile for the MAXe Visualiser (client work, live at
 * visualiser.maxe.com.au).
 *
 * "Placing a bay": a whole store built in the app, cut out like a scale
 * model, with one bay held above the floor over its footprint. On hover the
 * bay lowers into place, then the room turns 12 degrees. The client's logo sits
 * top left.
 *
 * The turn is 24 frames of the same scene in one tall picture, stepped through
 * by background position. It is fetched on the first hover; until it is there
 * the bay just lowers. On leaving, a second copy of the starting picture
 * fades in over everything, and the rest resets underneath it.
 *
 * Both layers are the app's own 3D scene rendered from one camera with a
 * transparent background: the store (with the bay's floor shadow) and the
 * lifted bay. They fill the tile, so the points below, projected from the
 * bay's bounding box by the same camera, are plain tile cqw (viewBox
 * 100 x 62.5). Images are pre-sized webp, so they skip the optimiser.
 */
type Points = readonly (readonly [number, number])[];

// Corner order: back left, back right, front right, front left.
const FOOTPRINT: Points = [
  [47.05, 46.94],
  [58.03, 51.33],
  [55.85, 52.88],
  [44.82, 48.38],
];
const BAY_BOTTOM: Points = [
  [47.02, 42.16],
  [58.13, 46.43],
  [55.92, 47.95],
  [44.76, 43.57],
];
const BAY_TOP: Points = [
  [46.91, 26.05],
  [58.45, 29.88],
  [56.16, 31.24],
  [44.56, 27.31],
];

const polygon = (points: Points) => points.map((point) => point.join(",")).join(" ");

const TURN = "/projects/maxe-visualiser/thumb-turn.webp";

/** The store with the bay held above its footprint. */
function Room({ className }: { className: string }) {
  return (
    <div className={className}>
      <Image
        src="/projects/maxe-visualiser/thumb-store.webp"
        alt=""
        fill
        unoptimized
        sizes="716px"
        className={family.fill}
      />
      <svg className={styles.overlay} viewBox="0 0 100 62.5">
        <polygon className={styles.footprint} points={polygon(FOOTPRINT)} />
        <g className={styles.drops}>
          {FOOTPRINT.map(([x, y], i) => (
            <line key={x} x1={x} y1={y} x2={BAY_BOTTOM[i][0]} y2={BAY_BOTTOM[i][1]} />
          ))}
        </g>
      </svg>
      <div className={styles.bay}>
        <Image
          src="/projects/maxe-visualiser/thumb-bay.webp"
          alt=""
          fill
          unoptimized
          sizes="716px"
          className={family.fill}
        />
        {/* The app's selection box; the back edges stay hidden by the bay. */}
        <svg className={styles.overlay} viewBox="0 0 100 62.5">
          <polygon className={styles.box} points={polygon(BAY_TOP)} />
          <polyline className={styles.box} points={polygon(BAY_BOTTOM.slice(1))} />
          {BAY_BOTTOM.slice(1).map(([x, y], i) => (
            <line
              key={x}
              className={styles.box}
              x1={x}
              y1={y}
              x2={BAY_TOP[i + 1][0]}
              y2={BAY_TOP[i + 1][1]}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function MaxeVisualiserPreview() {
  const tile = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = tile.current?.closest("a");
    if (!card) return;
    const load = () => {
      const hovers = matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches;
      if (!hovers && !card.hasAttribute("data-onscreen")) return;
      stopListening();
      const frames = new window.Image();
      frames.src = TURN;
      frames.decode().then(
        () => tile.current?.setAttribute("data-turns", ""),
        () => {},
      );
    };
    const stopListening = () => {
      card.removeEventListener("pointerenter", load);
      card.removeEventListener("focus", load);
      card.removeEventListener("cardenter", load);
    };
    card.addEventListener("pointerenter", load);
    card.addEventListener("focus", load);
    card.addEventListener("cardenter", load);
    return stopListening;
  }, []);

  return (
    <div
      ref={tile}
      className={cn(base.tile, family.tile, family.neutral, family.grain, styles.tile)}
      aria-hidden="true"
    >
      <div className={cn(family.contact, styles.contact)} />
      <Room className={styles.still} />
      <div className={styles.turn} />
      <Room className={styles.start} />
      <div className={styles.logo}>
        <Image
          src="/projects/maxe/logo.png"
          alt=""
          fill
          sizes="160px"
          className={styles.logoImage}
        />
      </div>
    </div>
  );
}
