import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./RenderingPreview.module.css";

/*
 * Preview tile for the 3D rendering work: two of the real space renders for
 * MAXe, one camera, the pharmacy bare on the left of a thin line and styled on
 * the right. On hover the line slides away and the whole space is styled.
 */
export function RenderingPreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image src="/projects/3d-rendering/thumb-clean.webp" alt="" fill unoptimized sizes="716px" />
      <Image src="/projects/3d-rendering/thumb-styled.webp" alt="" fill unoptimized sizes="716px" className={styles.styled} />
      <span className={styles.line} />
    </div>
  );
}
