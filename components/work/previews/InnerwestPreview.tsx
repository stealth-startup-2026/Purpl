import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./InnerwestPreview.module.css";

/**
 * Preview tile for Inner West Volley (client work, live at innerwestvolley.com.au).
 * The home page on desktop and phone, captured from the live site and framed on
 * a ground in the brand colour (desktop 1440x900 @2x, phone 390x844 @3x).
 * On hover the ground wipes to the club's bright blue, behind the screens.
 */
export function InnerwestPreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image
        src="/projects/innerwest/responsive.jpg"
        alt="Inner West Volley home page on desktop and phone"
        width={2560}
        height={1600}
        className={styles.image}
        priority
      />
      <span className={base.shotGround}><span className={styles.wipe} /></span>
    </div>
  );
}
