import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./RenderingPreview.module.css";

/*
 * Preview tile for the 3D rendering work: a sports shop we rendered, as a plain
 * grey sketch on the left of a thin line and finished on the right. On hover the
 * line slides away and the whole shop is finished. The sketch is drawn from the
 * render itself, so the two line up.
 */
export function RenderingPreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image src="/projects/3d-rendering/thumb-before.webp" alt="" fill unoptimized sizes="716px" />
      <Image src="/projects/3d-rendering/thumb-after.webp" alt="" fill unoptimized sizes="716px" className={styles.after} />
      <span className={styles.line} />
    </div>
  );
}
