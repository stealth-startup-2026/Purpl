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

  // The top row comes first and stays in front: its middle pair fades in, then
  // the outer pair slides out from behind it in mirror image. The other rows
  // wait hidden behind that row and drop into place from there, lowest first,
  // so better work always lies over the rest. Cards keep their size throughout.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = grid.current.getBoundingClientRect();
    const cards = Array.from(grid.current.children)
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const rows = [...new Set(cards.map(({ box }) => Math.round(box.top)))].sort((a, b) => b - a);
    const rowGap = Math.min(130, 500 / rows.length);
    const start = 100;
    const spread = 520;
    const fall = 700;
    const total = start + spread + rows.length * rowGap + fall;
    const drops = cards.flatMap(({ card, box }) => {
      const row = rows.indexOf(Math.round(box.top));
      const toMiddle = bounds.left + bounds.width / 2 - (box.left + box.width / 2);
      const outer = Math.abs(toMiddle) > box.width;
      // Held until every row has landed, or the top row would slip to the back.
      const zIndex = 4 + row * 2 + (outer ? 0 : 1);
      const layer = card.animate([{ zIndex }, { zIndex }], total);
      if (row === rows.length - 1) {
        const tucked = `translateX(${outer ? Math.sign(toMiddle) * box.width : 0}px)`;
        return [layer, card.animate(
          [
            { transform: tucked, opacity: 0, easing: "ease-out" },
            { transform: tucked, opacity: outer ? 0 : 1, offset: 0.4, easing: "cubic-bezier(.3,0,.2,1)" },
            { transform: "none", opacity: 1 },
          ],
          { duration: spread, delay: start, fill: "backwards" },
        )];
      }
      const behind = `translateY(${bounds.top - box.top}px)`;
      return [layer, card.animate(
        [
          { transform: behind, opacity: 0, easing: "step-start" },
          { transform: behind, opacity: 1, offset: 0.01, easing: "cubic-bezier(.45,0,.15,1)" },
          { transform: "none", opacity: 1 },
        ],
        { duration: fall, delay: start + spread - 60 + row * rowGap, fill: "backwards" },
      )];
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
