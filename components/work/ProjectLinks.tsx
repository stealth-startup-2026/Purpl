"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import styles from "./ProjectLinks.module.css";

/** How long after the last scroll the pinned buttons turn solid again. */
const SETTLE = 220;

/**
 * The "about us" and "contact" buttons for the open folder. They sit over the
 * grid's first row, or, with `pinned`, stay at the bottom left of the screen,
 * see-through while the page is scrolling.
 */
export function ProjectLinks({ open, pinned = false }: { open: boolean; pinned?: boolean }) {
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = nav.current;
    if (!element || !open || !pinned) return;
    let timer = 0;
    const settle = () => element.removeAttribute("data-scrolling");
    const scroll = () => {
      element.setAttribute("data-scrolling", "");
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, SETTLE);
    };
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      window.clearTimeout(timer);
      settle();
    };
  }, [open, pinned]);

  return (
    <nav
      ref={nav}
      className={styles.links}
      data-open={open}
      data-pinned={pinned}
      inert={!open}
      aria-label="About purpl"
    >
      <Link href="/about">about us</Link>
      <Link href="/contact">contact</Link>
    </nav>
  );
}
