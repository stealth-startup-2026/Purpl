import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./BetaOnePreview.module.css";

/**
 * Preview tile for Beta One (unofficial concept, live at beta-one-ten.vercel.app).
 * Only the 3D gym from the opening view, without the bar and the words. On hover
 * it comes a little closer.
 */
export function BetaOnePreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image
        src="/projects/beta-one/cover.webp"
        alt="Low poly 3D model of a bouldering gym"
        width={2400}
        height={1500}
        className={styles.image}
        priority
      />
    </div>
  );
}
