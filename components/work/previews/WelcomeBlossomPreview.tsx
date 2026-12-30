import Image from "next/image";
import { UPGRADES } from "@/lib/upgrades";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./WelcomeBlossomPreview.module.css";

/**
 * Preview tile for Welcome Blossom (client work, live at welcomeblossom.com.au).
 * The home page on desktop and phone, captured from the live site and framed on
 * a ground in the brand colour (desktop 1440x900 @2x, phone 390x844 @3x).
 * On hover a deeper pink blooms out from behind the screens.
 */
export function WelcomeBlossomPreview() {
  return (
    <div className={cn(base.tile, styles.tile)} aria-hidden="true">
      <Image
        src="/projects/welcome-blossom/responsive.jpg"
        alt="Welcome Blossom home page on desktop and phone"
        width={2560}
        height={1600}
        className={styles.image}
        {...(UPGRADES.base ? { sizes: "(min-width: 1024px) 50vw, 100vw", loading: "eager" as const } : { priority: true })}
      />
      <span className={base.shotGround}><span className={styles.bloom} /></span>
    </div>
  );
}
