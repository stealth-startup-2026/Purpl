import Image from "next/image";
import { UPGRADES } from "@/lib/upgrades";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./BetaOnePreview.module.css";

/**
 * Preview tile for Beta One (unofficial concept, live at beta-one-ten.vercel.app).
 * The home page on desktop and phone, captured from the live site and framed on
 * the teal of the gym's walls (desktop 1440x900 @2x, phone 390x844 @3x), with the
 * site's own 3D crimp hold in front. On hover it punches in.
 */
export function BetaOnePreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <div className={styles.shot}>
        <Image
          src="/projects/beta-one/responsive.jpg"
          alt="Beta One website concept on desktop and phone"
          width={2560}
          height={1600}
          className={styles.image}
          {...(UPGRADES.base ? { sizes: "(min-width: 1024px) 50vw, 100vw", loading: "eager" as const } : { priority: true })}
        />
        <Image src="/projects/beta-one/crimp.webp" alt="" width={969} height={375} className={styles.hold} {...(UPGRADES.base ? { sizes: "(min-width: 1024px) 30vw, 60vw", loading: "eager" as const } : { priority: true })} />
      </div>
    </div>
  );
}
