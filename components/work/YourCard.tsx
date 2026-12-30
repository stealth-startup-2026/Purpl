"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { labelOf } from "@/components/enquiry/b2/sentence";
import { useYours } from "@/lib/yours";
import styles from "./YourCard.module.css";

/**
 * The last sheet in the folder, closed. Blank until it has a name; then set like
 * the projects before it, at the same size. The pictures are the contact page's
 * own scene, drawn wide. `look` is the project card's own class, since the grid
 * and the list each have their own.
 */
export function YourCard({ look, copy, style, art }: { look: string; copy: string; style?: CSSProperties; /** The other cards have their pictures. */ art: boolean }) {
  const { kind, name } = useYours();
  return (
    <Link href="/yours" scroll={false} className={`${look} ${styles.card}`} style={style} data-cell data-tier="1" data-yours-card data-filled={Boolean(name)}>
      <span className={styles.art}>
        {name && art && (
          <picture>
            <img src={`/brand/yours/${kind ?? "empty"}.webp`} alt="" />
          </picture>
        )}
      </span>
      <span className={copy}>
        <strong className={styles.name}>{name || "\u00a0"}</strong>
        <small>{name ? <>i&rsquo;d like {labelOf(kind ?? "") || "something"}</> : "\u00a0"}</small>
      </span>
      {!name && <span className={styles.word}>yours</span>}
    </Link>
  );
}
