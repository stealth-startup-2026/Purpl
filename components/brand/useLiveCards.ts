import { useEffect, type RefObject } from 'react';

const PLAY = 3200;
const REST = 1500;
/** The folder's opening is over by now (see FolderPortfolio). */
const OPENING = 2250;

/** Where the list has two columns of equal cards (see FolderPortfolio.module.css). */
const TABLET = '(min-width: 641px)';

/**
 * Phones have no hover, so the big cards play their hover effect while they
 * are on screen instead. `data-onscreen` stays on for as long as the picture is
 * in view, with `cardenter` and `cardleave` at each end, for the clips, which
 * loop by themselves. `data-live` turns on and off, so the rest replay. The
 * phone's small rows (`data-live-art="tablet"`) stay still.
 */
export function useLiveCards(list: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active || !list.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pictures = Array.from(list.current.querySelectorAll('[data-live-art]'));
    const timers = new Map<Element, number>();

    const pulse = (card: Element, on: boolean) => {
      card.toggleAttribute('data-live', on);
      timers.set(card, window.setTimeout(() => pulse(card, !on), on ? PLAY : REST));
    };
    const leave = (card: Element) => {
      if (!timers.has(card)) return;
      window.clearTimeout(timers.get(card));
      timers.delete(card);
      card.removeAttribute('data-live');
      card.removeAttribute('data-onscreen');
      card.dispatchEvent(new Event('cardleave'));
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const card = entry.target.closest('a');
        if (!card) continue;
        if (entry.intersectionRatio < 0.45) leave(card);
        else if (!timers.has(card) && (entry.target.getAttribute('data-live-art') !== 'tablet' || window.matchMedia(TABLET).matches)) {
          card.setAttribute('data-onscreen', '');
          card.dispatchEvent(new Event('cardenter'));
          pulse(card, true);
        }
      }
    }, { threshold: 0.5 });
    const start = window.setTimeout(() => pictures.forEach(picture => observer.observe(picture)), OPENING);

    return () => {
      window.clearTimeout(start);
      observer.disconnect();
      Array.from(timers.keys()).forEach(leave);
    };
  }, [list, active]);
}
