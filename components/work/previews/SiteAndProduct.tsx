"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./SiteAndProduct.module.css";

/*
 * A client site top left with a 3D model of the product in front, bottom right
 * (where the club and shop tiles have the phone), and the client's logo below.
 * The site is a still of its hero under a simplified page. On hover the hero plays, as on the real
 * site. The clip starts and ends on the still, so it loops without a jump. It
 * is only fetched on the first hover, or once on screen in the phone list (see
 * useLiveCards), and never for reduced motion.
 */
interface SiteAndProductProps {
  still: string;
  clip: string;
  /** What stays put over the hero: the site's bar, menu and so on. */
  page: string;
  /** A headline that clears once the clip is moving, and is back for its start. */
  headline?: string;
  /** The product and its floor shadow, one picture rendered from the 3D model. */
  product: { src: string; width: number; height: number };
  logo: { src: string; width: number; height: number };
}

/** Seconds at each end of the clip where the headline shows. */
const HEADLINE_IN = 0.35;

export function SiteAndProduct({ still, clip: clipSrc, page, headline, product, logo }: SiteAndProductProps) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const clip = video.current;
    const card = clip?.closest("a");
    if (!clip || !card) return;
    const allowed = matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    let rewind = 0;
    const markMoving = () => {
      const moving = clip.currentTime > HEADLINE_IN && clip.currentTime < clip.duration - HEADLINE_IN;
      clip.toggleAttribute("data-moving", moving && clip.hasAttribute("data-playing"));
    };

    const play = () => {
      if (!allowed.matches && !card.hasAttribute("data-onscreen")) return;
      window.clearTimeout(rewind);
      // Leaving before it has loaded rejects the promise; nothing to do then.
      clip.play().catch(() => {});
    };
    const stop = () => {
      // Lifting a finger also counts as the pointer leaving.
      if (card.hasAttribute("data-onscreen")) return;
      clip.removeAttribute("data-playing");
      clip.removeAttribute("data-moving");
      window.clearTimeout(rewind);
      // Once the still has faded back over it.
      rewind = window.setTimeout(() => {
        clip.pause();
        clip.currentTime = 0;
      }, 350);
    };
    const show = () => {
      if (card.matches(":hover, :focus-visible, [data-onscreen]")) clip.setAttribute("data-playing", "");
    };

    card.addEventListener("pointerenter", play);
    card.addEventListener("pointerleave", stop);
    card.addEventListener("cardenter", play);
    card.addEventListener("cardleave", stop);
    card.addEventListener("focus", play);
    card.addEventListener("blur", stop);
    clip.addEventListener("playing", show);
    clip.addEventListener("timeupdate", markMoving);
    return () => {
      window.clearTimeout(rewind);
      card.removeEventListener("pointerenter", play);
      card.removeEventListener("pointerleave", stop);
      card.removeEventListener("cardenter", play);
      card.removeEventListener("cardleave", stop);
      card.removeEventListener("focus", play);
      card.removeEventListener("blur", stop);
      clip.removeEventListener("playing", show);
      clip.removeEventListener("timeupdate", markMoving);
    };
  }, []);

  return (
    <div className={cn(base.tile, family.tile, family.neutral, family.grain)} aria-hidden="true">
      <div className={styles.site}>
        <div className={styles.bar}><i /><i /><i /></div>
        <div className={styles.screen}>
          <Image src={still} alt="" fill unoptimized sizes="608px" className={family.fill} />
          <video
            ref={video}
            className={styles.clip}
            src={clipSrc}
            muted
            loop
            playsInline
            preload="none"
            tabIndex={-1}
          />
          {headline && (
            <Image src={headline} alt="" fill unoptimized sizes="608px" className={cn(family.fill, styles.headline)} />
          )}
          <Image src={page} alt="" fill unoptimized sizes="608px" className={family.fill} />
        </div>
      </div>
      <Image {...logo} alt="" unoptimized loading="eager" className={styles.logo} />
      <Image {...product} alt="" unoptimized loading="eager" className={styles.product} />
    </div>
  );
}
