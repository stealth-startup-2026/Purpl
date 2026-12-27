"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Project } from "./projects";
import { cellFor, tierFor } from "./gridLayout";
import styles from "./ProjectGrid.module.css";

interface Item {
  id: string;
  brand: string;
  subtitle?: string;
  category: string;
  preview: ReactNode;
  placeholder?: boolean;
}

/* Development only: see how the grid holds more projects. */
const DEV = process.env.NODE_ENV === "development";
const TEST_SIZES = [0, 14, 18, 24];
function withPlaceholders(projects: Item[], total: number): Item[] {
  const extra = Array.from({ length: Math.max(0, total - projects.length) }, (_, index): Item => ({
    id: `placeholder-${index}`,
    brand: `Project ${projects.length + index + 1}`,
    category: "placeholder",
    preview: <span className={styles.placeholder} />,
    placeholder: true,
  }));
  return [...projects, ...extra];
}

/**
 * Desktop view of the project folder: a flat, ruled grid with the best work at
 * the top and in the middle (see `gridLayout.ts`). Every box is identical,
 * a whole picture over a title, in a thin border whose purple fades out from the top centre.
 */
export function ProjectGrid({ projects, open }: { projects: Project[]; open: boolean }) {
  const [testSize, setTestSize] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const items = useMemo<Item[]>(() => (DEV ? withPlaceholders(projects, testSize) : projects), [projects, testSize]);

  // The best card fades in alone at the top centre with the rest stacked behind
  // it. Then it splits down the centre line and the stack spreads in one motion,
  // each card going straight to its own cell, the left half mirroring the
  // right. Better work lies over the rest, and cards keep their size throughout.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const element = grid.current;
    const bounds = element.getBoundingClientRect();
    const middle = bounds.left + bounds.width / 2;
    const cards = Array.from(element.children)
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const appear = { delay: 80, duration: 240 };
    const spread = { delay: appear.delay + appear.duration, duration: 950 };
    const total = spread.delay + spread.duration;
    const drops = cards.flatMap(({ card, box }) => {
      const fromMiddle = box.left + box.width / 2 - middle;
      const outer = Math.abs(fromMiddle) > box.width;
      const left = fromMiddle < 0;
      const y = bounds.top - box.top;
      const stacked = `translate(${-fromMiddle}px, ${y}px)`;
      // Held to the end, so no card changes layer while others are moving.
      const rowsBelow = Math.round((bounds.bottom - box.bottom) / box.height);
      const zIndex = 4 + 4 * rowsBelow + (outer ? 0 : 2) + (left ? 0 : 1);
      const layer = card.animate([{ zIndex }, { zIndex }], total);
      const move = card.animate(
        // The right card of a middle pair lies over the left one but is cut at
        // the centre line, so each half opens out by the same amount.
        left || outer
          ? [{ transform: stacked }, { transform: "none" }]
          : [
            { transform: stacked, clipPath: `inset(-1px -1px -1px ${box.width / 2}px)` },
            { transform: "none", clipPath: "inset(-1px)" },
          ],
        { ...spread, easing: "cubic-bezier(.5,0,.15,1)", fill: "backwards" },
      );
      // The rest stay hidden until the first card is solid enough to cover them.
      const top = Math.abs(y) < 1 && !outer;
      const reveal = !top ? { delay: spread.delay, duration: 1 }
        : left ? appear : { delay: spread.delay - 40, duration: 200 };
      const show = card.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { ...reveal, easing: "ease-out", fill: "backwards" },
      );
      return [layer, move, show];
    });
    // Cards ignore the pointer's hover until the last row has landed.
    element.dataset.opening = "";
    // A moment after they land, so a hover already under way eases in.
    const landed = window.setTimeout(() => delete element.dataset.opening, total + 60);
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
      <div ref={grid} className={styles.grid}>
        {items.map((item, index) => {
          return (
            <Link
              key={item.id}
              href={item.placeholder ? "/" : `/${item.id}`}
              aria-label={`View ${item.brand} project`}
              className={styles.card}
              style={cellFor(index)}
              data-card={item.id}
              data-tier={tierFor(index)}
              onClick={item.placeholder ? (event) => event.preventDefault() : undefined}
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

      {DEV && open && (
        <div className={styles.dev} role="group" aria-label="Preview more projects (development only)">
          {TEST_SIZES.map((size) => (
            <button key={size} type="button" aria-pressed={testSize === size} onClick={() => setTestSize(size)}>
              {size || projects.length} projects
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
