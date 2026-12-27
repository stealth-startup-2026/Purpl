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
 * bay lowers into place. The client's logo sits top left, as on the MAXe tile.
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

export function MaxeVisualiserPreview() {
  return (
    <div
      className={cn(base.tile, family.tile, family.neutral, family.grain, styles.tile)}
      aria-hidden="true"
    >
      <div className={cn(family.contact, styles.contact)} />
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
