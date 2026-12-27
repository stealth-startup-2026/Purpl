"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import base from "./preview-base.module.css";
import family from "./maxe-family.module.css";
import styles from "./MaxeSitePreview.module.css";

/*
 * Preview tile for MAXe (client work, live at maxe.com.au).
 *
 * The site on a desktop monitor: a finished wall from the home page's own
 * footage under a simplified page (logo, menu, headline, button). On hover the
 * wall flies apart into its crate and builds itself again, as the home page
 * does. The clip starts and ends on the still, so it loops without a jump. It
 * is only fetched on the first hover, and never for touch or reduced motion.
 *
 * The earlier tile, five spaces in one run, is kept in MaxePreview.tsx: swap
 * the two in projects.tsx to go back to it.
 */
export function MaxeSitePreview() {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const clip = video.current;
    const card = clip?.closest("a");
    if (!clip || !card) return;
    const allowed = matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    let rewind = 0;

    const play = () => {
      if (!allowed.matches) return;
      window.clearTimeout(rewind);
      // Leaving before it has loaded rejects the promise; nothing to do then.
      clip.play().catch(() => {});
    };
    const stop = () => {
      clip.removeAttribute("data-playing");
      window.clearTimeout(rewind);
      // Once the still has faded back over it.
      rewind = window.setTimeout(() => {
        clip.pause();
        clip.currentTime = 0;
      }, 350);
    };
    const show = () => {
      if (card.matches(":hover, :focus-visible")) clip.setAttribute("data-playing", "");
    };

    card.addEventListener("pointerenter", play);
    card.addEventListener("pointerleave", stop);
    card.addEventListener("focus", play);
    card.addEventListener("blur", stop);
    clip.addEventListener("playing", show);
    return () => {
      window.clearTimeout(rewind);
      card.removeEventListener("pointerenter", play);
      card.removeEventListener("pointerleave", stop);
      card.removeEventListener("focus", play);
      card.removeEventListener("blur", stop);
      clip.removeEventListener("playing", show);
    };
  }, []);

  return (
    <div className={cn(base.tile, family.tile, family.ground, family.grain)} aria-hidden="true">
      <div className={cn(family.contact, styles.contact)} />
      <div className={styles.stand} />
      <div className={styles.monitor}>
        <div className={styles.screen}>
          <Image src="/projects/maxe/thumb-wall.webp" alt="" fill unoptimized sizes="608px" className={family.fill} />
          <video
            ref={video}
            className={styles.clip}
            src="/projects/maxe/thumb-build.mp4"
            muted
            loop
            playsInline
            preload="none"
            tabIndex={-1}
          />
          <Image src="/projects/maxe/thumb-page.webp" alt="" fill unoptimized sizes="608px" className={family.fill} />
        </div>
      </div>
    </div>
  );
}
