'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './ScrollCue.module.css';
import { UPGRADES } from '@/lib/upgrades';
import { heroScrollEnd } from './heroScroll';

export function ScrollCue({ startsVisible }: { startsVisible: boolean }) {
  const [visible, setVisible] = useState(startsVisible);
  const cue = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const finalFolderScroll = heroScrollEnd();
      const more = window.scrollY < finalFolderScroll - 2;
      // Disabling the button would drop a keyboard visitor's place on the page,
      // so hand it on to the folder they scrolled to.
      if (!more && cue.current?.matches(':focus-visible')) {
        document.querySelector<HTMLElement>('[data-hero-viewport] [role="button"]')?.focus({ preventScroll: true });
      }
      setVisible(more);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const observer = new ResizeObserver(onScroll);
    const intro = document.querySelector('[data-hero-intro]');
    if (intro) observer.observe(intro);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer.disconnect();
    };
  }, []);

  return (
    <button
      ref={cue}
      type="button"
      className={styles.cue}
      data-visible={visible}
      data-arrow={UPGRADES.blank}
      aria-label="Scroll to explore our work"
      aria-hidden={!visible}
      disabled={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({
        top: heroScrollEnd(),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })}
    >
      {!UPGRADES.blank && <span className={styles.label}>scroll</span>}
      <svg width="28" height="32" viewBox="0 0 18 22" fill="none" aria-hidden="true">
        <path d="M9 4v13m-5-5 5 5 5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
