"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project } from "./projects";
import { TOPICS, arrange, hasTopic, related, type TopicId } from "./semanticMap";
import styles from "./SemanticGrid.module.css";

/** How a ring shows itself. Still being chosen, so development has a switch. */
type Look = "size" | "colour" | "both";
const LOOKS: { id: Look; label: string }[] = [
  { id: "size", label: "size only" },
  { id: "colour", label: "colour only" },
  { id: "both", label: "both" },
];
const DEFAULT_LOOK: Look = "both";

const RING_ORDER = { core: 0, inner: 1, outer: 2 };
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Desktop view of the project folder. Priority runs outwards from the centre
 * and picking a topic re-deals the same cards around it; see `semanticMap.ts`.
 */
export function SemanticGrid({ projects, open }: { projects: Project[]; open: boolean }) {
  const [topic, setTopic] = useState<TopicId>("all");
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [focus, setFocus] = useState<string | null>(null);
  const seats = useMemo(() => arrange(projects, topic), [projects, topic]);
  const grid = useRef<HTMLDivElement>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const running = useRef<Animation[]>([]);

  const cards = () => Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-card]") ?? []);
  const stop = () => {
    running.current.forEach((animation) => animation.cancel());
    running.current = [];
  };

  // Read positions mid-flight too, so quick changes carry on from where the
  // cards are instead of jumping.
  function remember() {
    before.current = new Map(cards().map((card) => [card.dataset.card!, card.getBoundingClientRect()]));
    setFocus(null);
  }

  // Move each card from its old cell to its new one. Real width and height
  // change, rather than scale, so text and artwork never stretch.
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from) return;
    stop();
    if (reducedMotion()) return;
    const moves = cards().map((card) => ({ card, now: card.getBoundingClientRect() }));
    running.current = moves.flatMap(({ card, now }) => {
      const old = from.get(card.dataset.card!);
      if (!old) return [];
      return card.animate(
        [
          { transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)`, width: `${old.width}px`, height: `${old.height}px` },
          { transform: "none", width: `${now.width}px`, height: `${now.height}px` },
        ],
        { duration: 720, easing: "cubic-bezier(.22,.75,.25,1)" },
      );
    });
  }, [topic, look]);

  // Deal the cards out of the folder: the centre lands first, then each ring.
  useLayoutEffect(() => {
    if (!open || !grid.current || reducedMotion()) return;
    const bounds = grid.current.getBoundingClientRect();
    const order = cards().sort(
      (a, b) => Number(a.dataset.order) - Number(b.dataset.order),
    );
    const deals = order.map((card, index) => ({ card, index, cell: card.getBoundingClientRect() }));
    running.current = deals.map(({ card, index, cell }) => {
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
    const settle = () => running.current.forEach((animation) => animation.finish());
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
      stop();
    };
  }, [open]);

  const focused = projects.find((project) => project.id === focus);
  const caption = focused?.description ?? TOPICS.find((item) => item.id === topic)!.caption;

  return (
    <div className={styles.root} data-look={look}>
      <div className={styles.bar}>
        <div className={styles.topics} role="group" aria-label="Bring a topic to the centre">
          {TOPICS.map((item) => (
            <button key={item.id} type="button" aria-pressed={topic === item.id} onClick={() => { remember(); setTopic(item.id); }}>
              {item.label}
              <span aria-hidden="true">{projects.filter((project) => hasTopic(project.id, item.id)).length}</span>
            </button>
          ))}
        </div>
        <p className={styles.caption} aria-hidden={Boolean(focused)}>
          <span key={caption}>{caption}</span>
        </p>
      </div>

      <div ref={grid} className={styles.grid} onPointerLeave={() => setFocus(null)}>
        {projects.map((project, index) => {
          const slot = seats.get(project.id)!;
          const onTopic = hasTopic(project.id, topic);
          return (
            <Link
              key={project.id}
              href={`/${project.id}`}
              aria-label={`View ${project.brand} project`}
              className={styles.card}
              data-card={project.id}
              data-slot={slot.name}
              data-order={RING_ORDER[slot.ring] * 100 + index}
              // An off-topic card can still fill a spare inner cell, but it
              // never wears that ring's colour.
              data-ring={onTopic ? slot.ring : "outer"}
              data-quiet={focus ? !related(focus, project.id) : !onTopic}
              onPointerEnter={() => setFocus(project.id)}
              onFocus={() => setFocus(project.id)}
              onBlur={() => setFocus(null)}
            >
              <span className={styles.face}>
                <span className={styles.art}>
                  <span className={styles.artScale}>{project.preview}</span>
                </span>
                <span className={styles.copy}>
                  <strong>{project.brand}</strong>
                  <small>{project.subtitle ?? project.category}</small>
                  <span className={styles.description}>{project.description}</span>
                </span>
                <span className={styles.arrow} aria-hidden="true">↗</span>
              </span>
            </Link>
          );
        })}
      </div>

      {process.env.NODE_ENV === "development" && open && (
        <div className={styles.looks} role="group" aria-label="Preview a look (development only)">
          {LOOKS.map((item) => (
            <button key={item.id} type="button" aria-pressed={look === item.id} onClick={() => { remember(); setLook(item.id); }}>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
