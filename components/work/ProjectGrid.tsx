"use client";

import Link from "next/link";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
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
  const highlight = useRef<HTMLSpanElement>(null);
  const leaving = useRef(0);
  const items = useMemo<Item[]>(() => (DEV ? withPlaceholders(projects, testSize) : projects), [projects, testSize]);

  // Move the highlight to a card, or fade it out when there is none. It glides
  // from wherever it is showing; with nothing showing it fades in on the spot.
  const point = useCallback((card: Element | null | undefined) => {
    const frame = highlight.current;
    if (!frame) return;
    window.clearTimeout(leaving.current);
    if (!card) {
      // Long enough to cross the line between two cards without letting go.
      leaving.current = window.setTimeout(() => delete frame.dataset.on, 60);
      return;
    }
    const { gridColumn, gridRow } = cellFor(Number((card as HTMLElement).dataset.place));
    const showing = Number(getComputedStyle(frame).opacity) > 0.05;
    if (!showing) frame.style.transition = "none";
    frame.style.setProperty("--col", String(Number(gridColumn) - 1));
    frame.style.setProperty("--row", String(Number(gridRow) - 1));
    if (!showing) {
      void frame.offsetWidth;
      frame.style.transition = "";
    }
    frame.dataset.on = "";
  }, []);

  const follow = (event: PointerEvent) => {
    if (event.pointerType === "touch" || grid.current?.dataset.opening !== undefined) return;
    point((event.target as Element).closest("[data-card]"));
  };

  // The best card fades in alone at the top centre with the rest stacked behind
  // it. The stack then fans out sideways, the left half mirroring the right, and
  // starts to drop shortly after, so the two movements overlap. The middle
  // columns lead and the outer ones follow a step behind. Every card stays
  // whole, with better work lying over the rest.
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const element = grid.current;
    const bounds = element.getBoundingClientRect();
    const middle = bounds.left + bounds.width / 2;
    const cards = Array.from(element.querySelectorAll("[data-card]"))
      .map((card) => ({ card, box: card.getBoundingClientRect() }));
    const appear = { delay: 80, duration: 240 };
    const across = { delay: appear.delay + appear.duration, duration: 760 };
    const down = { delay: across.delay + 200, duration: 800 };
    const outerStep = 140;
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
      return [layer, slide, drop, show];
    });
    // The highlight waits for the last row to land, then picks up a card the
    // pointer is already resting on.
    element.dataset.opening = "";
    const landed = window.setTimeout(() => {
      delete element.dataset.opening;
      const resting = element.querySelector("[data-card]:hover");
      if (resting) point(resting);
    }, total + 60);
    const settle = () => drops.forEach((drop) => drop.finish());
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
      drops.forEach((drop) => drop.cancel());
      window.clearTimeout(landed);
      delete element.dataset.opening;
    };
  }, [open, point]);

  return (
    <div className={styles.root}>
      <div ref={grid} className={styles.grid} onPointerOver={follow} onPointerLeave={() => point(null)}>
        {items.map((item, index) => {
          return (
            <Link
              key={item.id}
              href={item.placeholder ? "/" : `/${item.id}`}
              aria-label={`View ${item.brand} project`}
              className={styles.card}
              style={cellFor(index)}
              data-card={item.id}
              data-place={index}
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
        <span ref={highlight} className={styles.highlight} aria-hidden="true" />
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
