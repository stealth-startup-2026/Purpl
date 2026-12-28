import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./LanielStudioPreview.module.css";

/**
 * Preview tile for Laniel Studio (concept, live at lanielstudio.vercel.app).
 * Only the name card and the photos around it, captured from the site at
 * 1440x900 without its bar, small text and background. On hover it zooms out to
 * show more photos, as scrolling does on the site.
 */
export function LanielStudioPreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image
        src="/projects/laniel-studio/canvas.webp"
        alt="Laniel Studio name card surrounded by photos"
        width={2400}
        height={1500}
        className={styles.image}
        priority
      />
    </div>
  );
}
