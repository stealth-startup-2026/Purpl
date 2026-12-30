"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { labelOf } from "@/components/enquiry/b2/sentence";
import { useYours } from "@/lib/yours";
import { usePictureOf } from "./yourPicture";
import styles from "./YourCard.module.css";

/**
 * The last sheet in the folder, closed: the founders' empty plot, waiting. Once
 * the visitor has been in, their own place as they left it, name and all. After
 * a visit too short for that, the same building without its sign. `look` is the project card's own class, since the grid
 * and the list each have their own.
 */
export function YourCard({ look, copy, style, art }: { look: string; copy: string; style?: CSSProperties; /** The other cards have their pictures. */ art: boolean }) {
  const yours = useYours();
  const { kind, name } = yours;
  const own = usePictureOf(yours);
  const wish = labelOf(kind ?? "") || (name ? "something" : "");
  return (
    <Link href="/yours" scroll={false} className={`${look} ${styles.card}`} style={style} data-cell data-tier="1" data-yours-card>
      <span className={styles.art} data-art>
        {art && (
          <picture>
            <img src={own ?? `/brand/yours/${(name && kind) || "empty"}.webp`} alt="" />
          </picture>
        )}
      </span>
      <span className={`${copy} ${styles.copy}`}>
        <strong className={styles.name}>{name || "yours"}</strong>
        {wish && <small>i&rsquo;d like {wish}</small>}
      </span>
    </Link>
  );
}
