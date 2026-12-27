"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import type { Project } from "./projects";
import { cellFor, tierFor } from "./gridLayout";
import styles from "./ProjectGrid.module.css";

/**
 * Desktop view of the project folder: a flat, ruled grid with the best work at
 * the top and in the middle (see `gridLayout.ts`). Every box is identical,
 * a whole picture over a title, in a thin border whose purple fades out from the top centre.
 */
export function ProjectGrid({ projects, open }: { projects: Project[]; open: boolean }) {
  const grid = useRef<HTMLDivElement>(null);

  // The best card comes in alone at the top centre as a blank sheet from the
  // folder, with the rest stacked behind it, then fades into its project as it
  // moves off. The stack then fans out sideways, the left half mirroring the right, and
  // starts to drop shortly after, so the two movements overlap. The middle
  // columns lead and the outer ones follow a step behind. Every card stays
  // whole, with better work lying over the rest.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const element = grid.current;
    const bounds = element.getBoundingClientRect();
    const middle = bounds.left + bounds.width / 2;
    const cards = Array.from(element.children)
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const appear = { delay: 80, duration: 240 };
    const across = { delay: appear.delay + appear.duration, duration: 760 };
    const down = { delay: across.delay + 200, duration: 800 };
    const outerStep = 140;
    const reveal = { delay: across.delay + 120, duration: 620 };
    const total = down.delay + down.duration + outerStep;
    const easing = "cubic-bezier(.45,0,.15,1)";
    const drops = cards.flatMap(({ card, box }) => {
      const fromMiddle = box.left + box.width / 2 - middle;
      const outer = Math.abs(fromMiddle) > box.width;
      const left = fromMiddle < 0;
      const step = outer ? outerStep : 0;
      const y = bounds.top - box.top;
      // Held to the end, so no card changes layer while others are moving.
      const rowsBelow = Math.round((bounds.bottom - box.bottom) / box.height);
      const zIndex = 4 + 4 * rowsBelow + (outer ? 0 : 2) + (left ? 1 : 0);
      const layer = card.animate([{ zIndex }, { zIndex }], total);
      const slide = card.animate(
        [{ translate: `${-fromMiddle}px` }, { translate: "0px" }],
        { ...across, delay: across.delay + step, easing, fill: "backwards" },
      );
      const drop = card.animate(
        [{ transform: `translateY(${y}px)` }, { transform: "none" }],
        { ...down, delay: down.delay + step, easing, fill: "backwards" },
      );
      // The rest stay hidden until the first card is solid enough to cover them.
      const lead = left && !outer && Math.abs(y) < 1;
      const show = card.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { ...(lead ? appear : { delay: across.delay, duration: 1 }), easing: "ease-out", fill: "backwards" },
      );
      if (!lead) return [layer, slide, drop, show];
      const sheet = card.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { ...reveal, easing: "ease-in-out", fill: "backwards", pseudoElement: "::after" },
      );
      return [layer, slide, drop, show, sheet];
    });
    // Cards ignore the pointer's hover until the last row has landed.
    element.dataset.opening = "";
    const landed = window.setTimeout(() => delete element.dataset.opening, total);
    const settle = () => drops.forEach((drop) => drop.finish());
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
      drops.forEach((drop) => drop.cancel());
      window.clearTimeout(landed);
      delete element.dataset.opening;
    };
  }, [open]);

  return (
    <div className={styles.root}>
      <nav className={styles.links} data-open={open} aria-label="About purpl">
        <Link href="/about">about us</Link>
        <Link href="/contact">contact</Link>
      </nav>
      <div ref={grid} className={styles.grid}>
        {projects.map((item, index) => {
          return (
            <Link
              key={item.id}
              href={`/${item.id}`}
              scroll={false}
              aria-label={`View ${item.brand} project`}
              className={styles.card}
              style={cellFor(index)}
              data-card={item.id}
              data-tier={tierFor(index)}
            >
              <span className={styles.art}>
                <span className={styles.artScale}>{item.preview}</span>
              </span>
              <span className={styles.copy}>
                {/* Some names carry non-breaking spaces, too long for a small cell. */}
                <strong>{item.brand.replace(/\u00a0/g, " ")}</strong>
                <small>{item.subtitle ?? item.category}</small>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
