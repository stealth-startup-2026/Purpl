import Image from "next/image";
import { UPGRADES } from "@/lib/upgrades";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./MoupPreview.module.css";

/** On hover the pairwise demo makes its choice: one film is picked, one dims. */
export function MoupPreview() {
  return (
    <div className={cn(base.tile)}>
      <Image
        src="/moup-hero.png"
        alt="moup app screenshot"
        width={1332}
        height={888}
        sizes="(min-width: 1024px) 50vw, 100vw"
        {...(UPGRADES.base ? { loading: "eager" as const } : { priority: true })}
        className="absolute inset-0 h-full w-full object-cover object-top"
      />
      <span className={styles.pair} aria-hidden="true">
        <span className={styles.passed} />
        <span className={styles.picked} />
      </span>
    </div>
  );
}
