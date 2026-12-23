import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./MaxeVisualiserPreview.module.css";

/*
 * Preview tile for the MAXe Visualiser (client work, live at
 * visualiser.maxe.com.au).
 *
 * "Plan view to 3D": the app's own Bird's eye view of a layout sits over the
 * 3D room view of the same layout, both captured from the public
 * seed.html?layout=fashion-boutique-wall link with the app UI hidden and the
 * whole-fixture outline removed, so only the selected bay box shows. A
 * dimension rail measures the bay in the plan; two lines in the app's
 * selection green carry the bay's front edge from the plan into the room.
 * On hover the projection redraws.
 *
 * Line endpoints are in tile cqw units (viewBox 100 x 62.5), measured on the
 * green bay corners in the two captures and mapped through the card
 * positions in the CSS (room: left 24, top 4.5, 71.5 x 53.5; plan: left 4.5,
 * top 12, 36 x 18). Images are pre-sized webp, so they skip the optimiser.
 */
const PLAN_FRONT_LEFT = { x: 10.54, y: 24.93 };
const PLAN_FRONT_RIGHT = { x: 19.02, y: 24.93 };
const ROOM_FRONT_LEFT = { x: 45.18, y: 41.71 };
const ROOM_FRONT_RIGHT = { x: 56.14, y: 44.35 };

const LINES = [
  [PLAN_FRONT_LEFT, ROOM_FRONT_LEFT],
  [PLAN_FRONT_RIGHT, ROOM_FRONT_RIGHT],
] as const;

export function MaxeVisualiserPreview() {
  return (
    <div
      className={cn(base.tile, family.tile, family.ground, family.grain, styles.tile)}
      aria-hidden="true"
    >
      <div className={cn(family.panel, styles.room)}>
        <Image
          src="/projects/maxe-visualiser/thumb-3d.webp"
          alt=""
          fill
          unoptimized
          sizes="337px"
          className={family.fill}
        />
      </div>
      <div className={cn(family.panel, styles.plan)}>
        <Image
          src="/projects/maxe-visualiser/thumb-plan.webp"
          alt=""
          fill
          unoptimized
          sizes="170px"
          className={family.fill}
        />
      </div>
      <span className={cn(family.railH, styles.rail)} />
      <svg className={styles.lines} viewBox="0 0 100 62.5" preserveAspectRatio="none">
        {LINES.map(([from, to]) => (
          <line key={`${to.x}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} pathLength={1} />
        ))}
        {LINES.map(([, to]) => (
          <circle key={`${to.x}`} cx={to.x} cy={to.y} r={0.3} />
        ))}
      </svg>
    </div>
  );
}
