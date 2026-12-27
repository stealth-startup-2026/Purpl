"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Project } from "./projects";
import { cellFor, type GridKind } from "./gridLayout";
import styles from "./ProjectGrid.module.css";

interface Item {
  id: string;
  brand: string;
  subtitle?: string;
  category: string;
  preview: ReactNode;
  placeholder?: boolean;
}

/* Development only: compare the two layouts, and see them hold more projects. */
const DEV = process.env.NODE_ENV === "development";
const TEST_SIZES = [0, 14, 18, 24];
const KINDS: [GridKind, string][] = [["two-sizes", "Two sizes"], ["one-size", "One size"]];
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
 * the top and in the middle (see `gridLayout.ts`). Every card is built the same
 * way, a whole picture over a title strip, and only its size changes.
 */
export function ProjectGrid({ projects, open }: { projects: Project[]; open: boolean }) {
  const [testSize, setTestSize] = useState(0);
  const [kind, setKind] = useState<GridKind>("two-sizes");
  const grid = useRef<HTMLDivElement>(null);
  const items = useMemo<Item[]>(() => (DEV ? withPlaceholders(projects, testSize) : projects), [projects, testSize]);

  // Each card slides out of the folder to the head of its column, then drops
  // into its cell. The bottom row goes first, so the grid stacks up and the
  // best work lands last, on top.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = grid.current.getBoundingClientRect();
    const cards = Array.from(grid.current.children)
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const rows = [...new Set(cards.map(({ box }) => Math.round(box.top)))].sort((a, b) => b - a);
    const rowGap = Math.min(260, 800 / rows.length);
    const drops = cards.map(({ card, box }) => {
      // Across a row, the middle leads and the sides follow.
      const row = rows.indexOf(Math.round(box.top));
      const toFolder = bounds.left + bounds.width / 2 - (box.left + box.width / 2);
      const toTop = bounds.top - box.top;
      return card.animate(
        [
          { transform: `translate(${toFolder}px, ${toTop - box.height / 2 - 50}px) scale(.3)`, opacity: 0, easing: "cubic-bezier(.3,.6,.35,1)" },
          { opacity: 1, offset: 0.12, easing: "cubic-bezier(.3,.6,.35,1)" },
          { transform: `translate(0, ${toTop - 34}px) scale(1)`, opacity: 1, offset: 0.5, easing: "cubic-bezier(.6,0,.25,1)" },
          { transform: "none", opacity: 1 },
        ],
        { duration: 1050, delay: 320 + row * rowGap + (Math.abs(toFolder) / bounds.width) * 260, fill: "backwards" },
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
      <div ref={grid} className={styles.grid} data-kind={kind}>
        {items.map((item, index) => {
          const { size, ...cell } = cellFor(index, kind);
          return (
            <Link
              key={item.id}
              href={item.placeholder ? "/" : `/${item.id}`}
              aria-label={`View ${item.brand} project`}
              className={styles.card}
              style={cell}
              data-card={item.id}
              data-size={size}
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
        <div className={styles.dev} role="group" aria-label="Preview layouts (development only)">
          {KINDS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>
              {label}
            </button>
          ))}
          <i aria-hidden="true" />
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
