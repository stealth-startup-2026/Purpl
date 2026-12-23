import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./FramedPreview.module.css";

/*
 * Preview tile for Framed (client work, live at maxe.com.au/framed).
 *
 * "The dark gallery": Framed's own spotlit concrete wall (the public
 * poster-entrance still, tinted toward plum) holds one framed print of the
 * X-junction render. Beside it, like a wall label, sit the real finishes cut
 * from the site's finishes section: Black Sand and White Sand posts, then oak,
 * ply, white and black shelf chips. On hover the print swaps from the Black
 * Sand render to the White Sand one and the matching post brightens, the
 * site's own Black Sand / White Sand toggle. The family dimension rail runs
 * the height of the mat, so the finishes read as the print's label.
 *
 * Images are pre-sized webp, so they skip the optimiser. The tile is
 * aria-hidden: the row button carries the label.
 */
const CHIPS = ["oak", "ply", "white", "black"];

export function FramedPreview() {
  return (
    <div className={cn(base.tile, family.tile, family.ground, family.grain, styles.tile)} aria-hidden="true">
      <div className={styles.wall}>
        <Image
          src="/projects/framed/thumb-wall.webp"
          alt=""
          fill
          unoptimized
          sizes="(max-width: 720px) 92vw, 471px"
          className={family.fill}
        />
      </div>
      <div className={styles.tint} />

      <div className={cn(family.contact, styles.contact)} />
      <div className={styles.print}>
        <div className={styles.photo}>
          <Image
            src="/projects/framed/thumb-print-black.webp"
            alt=""
            fill
            unoptimized
            sizes="(max-width: 720px) 28vw, 152px"
            className={family.fill}
          />
          <Image
            src="/projects/framed/thumb-print-white.webp"
            alt=""
            fill
            unoptimized
            sizes="(max-width: 720px) 28vw, 152px"
            className={cn(family.fill, styles.alt)}
          />
        </div>
      </div>

      <span className={cn(family.railV, styles.rail)} />
      <div className={styles.finishes}>
        <div className={styles.posts}>
          <span className={cn(styles.post, styles.postBlack)}>
            <Image src="/projects/framed/thumb-post-black.webp" alt="" fill unoptimized sizes="8px" />
          </span>
          <span className={cn(styles.post, styles.postWhite)}>
            <Image src="/projects/framed/thumb-post-white.webp" alt="" fill unoptimized sizes="8px" />
          </span>
        </div>
        <div className={styles.chips}>
          {CHIPS.map((chip) => (
            <span key={chip} className={styles.chip}>
              <Image
                src={`/projects/framed/thumb-chip-${chip}.webp`}
                alt=""
                fill
                unoptimized
                sizes="32px"
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
