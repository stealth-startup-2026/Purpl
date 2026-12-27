"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { Project } from "./projects";
import { layOut, type AreaId } from "./semanticMap";
import styles from "./SemanticGrid.module.css";

interface Item {
  id: string;
  brand: string;
  subtitle?: string;
  category: string;
  preview: ReactNode;
  area?: AreaId;
  placeholder?: boolean;
}

/* Development only: see how the map holds more projects. */
const DEV = process.env.NODE_ENV === "development";
const TEST_SIZES = [0, 14, 18, 24];
function withPlaceholders(projects: Item[], total: number): Item[] {
  const areas: AreaId[] = ["shops", "apps", "volleyball", "shelving"];
  const extra = Array.from({ length: Math.max(0, total - projects.length) }, (_, index): Item => {
    const area = areas[index % areas.length];
    return {
      id: `placeholder-${index}`,
      brand: `Project ${projects.length + index + 1}`,
      subtitle: `Placeholder in ${area}`,
      category: area,
      preview: <span className={styles.placeholder} />,
      area,
      placeholder: true,
    };
  });
  return [...projects, ...extra];
}

const RING_ORDER = { core: 0, inner: 1, outer: 2 };

/** Offset and scale of the whole map. */
interface Camera {
  x: number;
  y: number;
  scale: number;
}
const WIDE: Camera = { x: 0, y: 0, scale: 1 };
const clamp = (value: number, low: number, high: number) =>
  low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));

/**
 * Desktop view of the project folder: a map where direction is subject and
 * closeness to the centre is priority (see `semanticMap.ts`). The first click
 * zooms the whole view in on that spot; a click on a card in view opens it.
 */
export function SemanticGrid({ projects, open }: { projects: Project[]; open: boolean }) {
  const [camera, setCamera] = useState<Camera>(WIDE);
  const [testSize, setTestSize] = useState(0);
  const [dragging, setDragging] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: Camera; moved: boolean } | null>(null);
  const zoomed = camera.scale > 1;

  const items = useMemo<Item[]>(() => (DEV ? withPlaceholders(projects, testSize) : projects), [projects, testSize]);
  const cells = useMemo(() => layOut(items), [items]);

  /** Keep the map filling the view, so it never drifts off into empty space. */
  const contain = useCallback(({ x, y, scale }: Camera): Camera => {
    if (!stage.current || !map.current) return WIDE;
    const view = stage.current.clientWidth;
    const { offsetWidth: width, offsetHeight: height, offsetLeft: left } = map.current;
    const margin = Math.min(36, left);
    return {
      x: clamp(x, view - margin - left - width * scale, margin - left),
      y: clamp(y, height - height * scale, 0),
      scale,
    };
  }, []);

  function zoomTo(card: HTMLElement) {
    if (!map.current) return;
    const { offsetWidth: width, offsetHeight: height } = map.current;
    // Smaller cards need a closer look, but never past most of the view's width.
    const scale = zoomed
      ? camera.scale
      : Math.min(clamp(250 / card.offsetHeight, 1.6, 2.6), (width * 0.75) / card.offsetWidth);
    setCamera(contain({
      x: width / 2 - (card.offsetLeft + card.offsetWidth / 2) * scale,
      y: height / 2 - (card.offsetTop + card.offsetHeight / 2) * scale,
      scale,
    }));
  }

  /** Is this card on screen, rather than cut off by the edge of the view? */
  function inView(card: HTMLElement) {
    const view = stage.current!.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    const across = Math.min(box.right, view.right) - Math.max(box.left, view.left);
    const down = Math.min(box.bottom, view.bottom) - Math.max(box.top, view.top);
    return across > box.width * 0.8 && down > box.height * 0.8;
  }

  // Escape zooms out, unless a project or the menu is open and wants it.
  useEffect(() => {
    if (!zoomed) return;
    const zoomOut = () => setCamera(WIDE);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || window.location.pathname !== "/" || document.querySelector("dialog[open]")) return;
      zoomOut();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", zoomOut);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", zoomOut);
    };
  }, [zoomed]);

  // A closed folder forgets the zoom, so it always opens on the whole map.
  useEffect(() => {
    if (!open) setCamera(WIDE);
  }, [open]);

  // Deal the cards out of the folder: the centre lands first, then each ring.
  useLayoutEffect(() => {
    if (!open || !map.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = map.current.getBoundingClientRect();
    const order = Array.from(map.current.querySelectorAll<HTMLElement>("[data-card]"))
      .sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order))
      .map((card) => ({ card, cell: card.getBoundingClientRect() }));
    const deals = order.map(({ card, cell }, index) => {
      const x = bounds.left + bounds.width / 2 - (cell.left + cell.width / 2);
      const y = bounds.top - 60 - (cell.top + cell.height / 2);
      return card.animate(
        [
          { transform: `translate(${x}px, ${y}px) rotate(${x > 0 ? 7 : -7}deg) scale(.3)`, opacity: 0 },
          { opacity: 1, offset: 0.18 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: 950,
          delay: 340 + index * 60 + Number(card.dataset.order) * 0.9,
          easing: "cubic-bezier(.22,.75,.25,1)",
          fill: "backwards",
        },
      );
    });
    const settle = () => deals.forEach((deal) => deal.finish());
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
      deals.forEach((deal) => deal.cancel());
    };
  }, [open]);

  function onPointerDown(event: PointerEvent) {
    drag.current = null;
    if (!zoomed || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, from: camera, moved: false };
  }
  function onPointerMove(event: PointerEvent) {
    const start = drag.current;
    if (!start || !event.buttons) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.moved && Math.hypot(x, y) < 6) return;
    if (!start.moved) {
      start.moved = true;
      stage.current?.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    setCamera(contain({ x: start.from.x + x, y: start.from.y + y, scale: start.from.scale }));
  }

  function onClickCapture(event: MouseEvent) {
    // The click that ends a drag is not a click on whatever is underneath.
    if (!drag.current?.moved || event.detail === 0) return;
    drag.current = null;
    event.preventDefault();
    event.stopPropagation();
  }

  function onCardClick(event: MouseEvent<HTMLElement>, item: Item) {
    // Opening in a new tab, and Enter on the keyboard, always go to the project.
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.detail > 0 && !modified && !(zoomed && inView(event.currentTarget))) {
      event.preventDefault();
      zoomTo(event.currentTarget);
    } else if (item.placeholder) {
      event.preventDefault();
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.bar}>
        {zoomed && (
          <button type="button" className={styles.zoomOut} onClick={() => setCamera(WIDE)}>
            zoom out
          </button>
        )}
      </div>

      <div
        ref={stage}
        className={styles.stage}
        data-zoomed={zoomed}
        data-dragging={dragging}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => { drag.current = null; setDragging(false); }}
        onClickCapture={onClickCapture}
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest("[data-card]")) setCamera(WIDE);
        }}
      >
        <div
          ref={map}
          className={styles.map}
          style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}
        >
          {items.map((item, index) => {
            const { ring, ...cell } = cells.get(item.id)!;
            return (
              <Link
                key={item.id}
                href={item.placeholder ? "/" : `/${item.id}`}
                aria-label={`View ${item.brand} project`}
                className={styles.card}
                style={{ left: `${cell.left}%`, top: `${cell.top}%`, width: `${cell.width}%`, height: `${cell.height}%` }}
                draggable={false}
                data-card={item.id}
                data-order={RING_ORDER[ring] * 100 + index}
                data-ring={ring}
                onClick={(event) => onCardClick(event, item)}
                onFocus={(event) => {
                  // Tabbing to a card outside the view brings it in.
                  const card = event.currentTarget;
                  if (zoomed && card.matches(":focus-visible") && !inView(card)) zoomTo(card);
                }}
              >
                <span className={styles.face}>
                  <span className={styles.art}>
                    <span className={styles.artScale}>{item.preview}</span>
                  </span>
                  <span className={styles.copy}>
                    {/* Some names carry non-breaking spaces, too long for a small cell. */}
                    <strong>{item.brand.replace(/\u00a0/g, " ")}</strong>
                    <small>{item.subtitle ?? item.category}</small>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {DEV && open && (
        <div className={styles.dev} role="group" aria-label="Preview more projects (development only)">
          {TEST_SIZES.map((size) => (
            <button key={size} type="button" aria-pressed={testSize === size} onClick={() => { setCamera(WIDE); setTestSize(size); }}>
              {size || projects.length} projects
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
