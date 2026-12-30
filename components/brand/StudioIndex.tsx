'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from './StudioIndex.module.css';

export function StudioIndex({ onWork }: { onWork?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const menuLines = useRef<HTMLSpanElement>(null);
  const legal = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const lines = menuLines.current;
    if (!lines) return;
    // Equal CSS heights can rasterize differently at fractional browser zoom.
    // Snap both thickness and row positions to the same physical pixel grid.
    const align = () => {
      const ratio = window.devicePixelRatio || 1;
      lines.style.setProperty('--bar-height', `${Math.max(2, Math.round(3 * ratio)) / ratio}px`);
      lines.style.setProperty('--bar-step', `${Math.round(10 * ratio) / ratio}px`);
      lines.style.removeProperty('transform');
      const top = lines.getBoundingClientRect().top;
      lines.style.transform = `translateY(${Math.round(top * ratio) / ratio - top}px)`;
    };
    align();
    window.addEventListener('resize', align);
    window.visualViewport?.addEventListener('resize', align);
    return () => {
      window.removeEventListener('resize', align);
      window.visualViewport?.removeEventListener('resize', align);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    // Dialog autofocus can select the only selectable text in the sheet.
    // Clear that opening artifact, without disabling deliberate copying later.
    const selection = window.getSelection();
    if (legal.current && selection?.containsNode(legal.current, true)) selection.removeAllRanges();
    // The fixed dialog sits in the top layer. Keep document overflow unchanged
    // so opening the menu preserves the sticky hero and its scroll progress.
  }, [open]);

  useEffect(() => {
    const menu = dialog.current;
    if (!open || !menu) return;
    // Hold the page still by refusing the scroll itself. The menu can still
    // scroll when it is taller than the window, and pinch zoom still works.
    const hold = (event: TouchEvent | WheelEvent) => {
      if ('touches' in event ? event.touches.length > 1 : event.ctrlKey) return;
      const scrolls = menu.scrollHeight > menu.clientHeight;
      if ((event.target === menu || !scrolls) && event.cancelable) event.preventDefault();
    };
    menu.addEventListener('touchmove', hold, { passive: false });
    // Chrome does not let a wheel over the backdrop be refused from the menu itself.
    window.addEventListener('wheel', hold, { passive: false });
    return () => {
      menu.removeEventListener('touchmove', hold);
      window.removeEventListener('wheel', hold);
    };
  }, [open]);

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        className={styles.trigger}
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="studio-index"
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}
      >
        <span ref={menuLines} className={styles.menuLines} aria-hidden="true"><i /><i /><i /></span>
      </button>
      <dialog
        ref={dialog}
        id="studio-index"
        className={styles.dialog}
        aria-label="Navigation"
        onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
        }}
      >
        {/* No close button inside: the menu lines above turn into an X while open,
            and a click there lands on the backdrop, which closes the menu. Escape
            also closes it. Focus starts on the sheet so no link looks preselected. */}
        <div className={styles.sheet} tabIndex={-1} autoFocus>
          <nav aria-label="Main navigation" className={styles.links}>
            <Link href={onWork ? '#folder-projects' : '/#folder-projects'} className={styles.item} onClick={event => { close(); if (onWork) { event.preventDefault(); onWork(); } }}>
              our work
            </Link>
            <Link href="/about" className={styles.item} onClick={close}>
              about us
            </Link>
            <span className={styles.item} aria-disabled="true">
              pricing
            </span>
            <Link href="/contact" className={styles.item} onClick={close}>
              contact
            </Link>
          </nav>
          <p ref={legal} className={styles.legal}>purpl solutions | ABN 35 957 511 248</p>
        </div>
      </dialog>
    </>
  );
}
