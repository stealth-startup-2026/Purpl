import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import styles from "./LunchDossierPreview.module.css";

/** On hover a highlighter runs once under "settled". */
export function LunchDossierPreview() {
  return (
    <div className={cn(base.tile)}>
      <Image
        src="/projects/lunch-dossier.png"
        alt="The Lunch Dossier app screenshot"
        width={1500}
        height={938}
        sizes="(min-width: 1024px) 50vw, 100vw"
        className="absolute inset-0 h-full w-full object-cover object-top"
      />
      <span className={styles.marker} aria-hidden="true" />
    </div>
  );
}
