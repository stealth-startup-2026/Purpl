import { Fragment, type CSSProperties } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./MaxePreview.module.css";

/*
 * Preview tile for MAXe (client work, live at maxe.com.au).
 *
 * "One system, many spaces": one fixture run of five bays split by 40 mm
 * slotted posts (drawn in CSS), standing on one shared floor, with a
 * dimension rail under the run. Each bay is a slice of a different public
 * space card from maxe.com.au, perspective-corrected so every panel top sits
 * at 6% and every bottom deck at 82% of the bay. The client's logo
 * sits above the run. On hover the bays light up one after another, left to
 * right; the pictures themselves never change.
 *
 * Images are pre-sized webp (2x the desktop tile), so they skip the
 * optimiser. The tile is aria-hidden: the row button carries the label.
 */
const BAYS = [1, 2, 3, 4, 5].map((n) => `/projects/maxe/thumb-bay-${n}.webp`);

export function MaxePreview() {
  return (
    <div className={cn(base.tile, family.tile, family.ground, family.grain)} aria-hidden="true">
      <div className={styles.logo}>
        <Image
          src="/projects/maxe/logo.png"
          alt=""
          fill
          sizes="160px"
          className={styles.logoImage}
        />
      </div>
      <div className={cn(family.contact, styles.contact)} />
      <div className={cn(family.panel, styles.fixture)}>
        <span className={styles.post} />
        {BAYS.map((src, i) => (
          <Fragment key={src}>
            <div className={styles.bay} style={{ "--bay": i } as CSSProperties}>
              <Image src={src} alt="" fill unoptimized sizes="84px" className={family.fill} />
            </div>
            <span className={styles.post} />
          </Fragment>
        ))}
        <div className={styles.floor} />
        <div className={styles.wash} />
      </div>
      <span className={cn(family.railH, styles.rail)} />
    </div>
  );
}
