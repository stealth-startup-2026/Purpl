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

  // The rows are dealt from the top of the grid at full size, bottom row first.
  // In each, the middle pair fades in, the outer pair slides out from behind it
  // in mirror image, and the whole row drops into place, uncovering the next one
  // beneath it. The middle lies over the sides, so left and right always match.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = grid.current.getBoundingClientRect();
    const cards = Array.from(grid.current.children)
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const rows = [...new Set(cards.map(({ box }) => Math.round(box.top)))].sort((a, b) => b - a);
    const rowGap = Math.min(260, 800 / rows.length);
    const drops = cards.map(({ card, box }) => {
      const row = rows.indexOf(Math.round(box.top));
      const toMiddle = bounds.left + bounds.width / 2 - (box.left + box.width / 2);
      const outer = Math.abs(toMiddle) > box.width;
      const tucked = outer ? Math.sign(toMiddle) * box.width : 0;
      const toTop = bounds.top - box.top;
      const zIndex = 4 + (rows.length - row) * 2 + (outer ? 0 : 1);
      return card.animate(
        [
          { transform: `translate(${tucked}px, ${toTop}px)`, opacity: 0, zIndex, easing: "ease-out" },
          { transform: `translate(${tucked}px, ${toTop}px)`, opacity: outer ? 0 : 1, zIndex, offset: 0.24, easing: "cubic-bezier(.4,0,.2,1)" },
          { transform: `translate(0, ${toTop}px)`, opacity: 1, zIndex, offset: 0.56, easing: "cubic-bezier(.5,0,.2,1)" },
          { transform: "none", opacity: 1, zIndex },
        ],
        { duration: 1050, delay: 320 + row * rowGap, fill: "backwards" },
      );
    });
    const settle = () => drops.forEach((drop) => drop.finish());
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
      drops.forEach((drop) => drop.cancel());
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
