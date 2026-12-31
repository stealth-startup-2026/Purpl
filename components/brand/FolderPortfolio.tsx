'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Kind } from '@/components/enquiry/b2/sentence';
import { LEAD, orderFor } from '@/lib/kinds';
import { UPGRADES } from '@/lib/upgrades';
import { readYours, writeYours } from '@/lib/yours';
import { cardLink, projects } from '@/components/work/projects';
import { arriveLast, SHEET_PAGE, sheetOf, THUMBED, tierFor } from '@/components/work/gridLayout';
import { ImagePreview } from '@/components/work/previews/ImagePreview';
import { ProjectGrid } from '@/components/work/ProjectGrid';
import { ProjectLinks } from '@/components/work/ProjectLinks';
import { PurplModel } from './PurplModel';
import { ScrollCue } from './ScrollCue';
import { BottomFade, PortfolioHeader } from './PortfolioChrome';
import { heroScrollEnd } from './heroScroll';
import { useHeroViewport } from './useHeroViewport';
import { useLiveCards } from './useLiveCards';
import styles from './FolderPortfolio.module.css';

const YourCard = dynamic(() => import('@/components/work/YourCard').then(module => module.YourCard));

// Wide screens open the folder into the project grid; narrower ones keep the
// list. Matches the grid's media query in the CSS.
const GRID_QUERY = '(min-width: 1024px)';
function subscribeToGrid(onChange: () => void) {
  const query = window.matchMedia(GRID_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether this page has been on screen before in this visit. */
let shownBefore = false;

/** Opened fresh, not reloaded, and the visitor scrolled before the scripts woke up. */
function scrolledAhead() {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entry?.type === 'navigate' && new URL(entry.name).pathname === window.location.pathname && window.scrollY > 0;
}

export function FolderPortfolio() {
  const showGrid = useSyncExternalStore(subscribeToGrid, () => window.matchMedia(GRID_QUERY).matches, () => false);
  const [open, setOpen] = useState(false);
  const [openRequest, setOpenRequest] = useState(0);
  const [heroReset, setHeroReset] = useState(0);
  const page = useRef<HTMLElement>(null);
  useHeroViewport(page);
  const firstShown = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    firstShown.current ??= !shownBefore;
    shownBefore = true;
    if (window.location.hash !== '#folder-projects') {
      if (UPGRADES.base && firstShown.current && scrolledAhead()) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    window.scrollTo({ top: heroScrollEnd(), behavior: 'instant' });
    setOpenRequest(1);
    // The hash is a one-off request to open the folder. Drop it once honoured,
    // so the address bar stops claiming it and a reload starts from the hero.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, []);
  // The cards' pictures wait for the visitor's first move; their names and links do not.
  // Then one card a frame, since all of them at once would hold up that first scroll.
  const [art, setArt] = useState(UPGRADES.base ? 0 : projects.length);
  useEffect(() => {
    if (art >= projects.length) return;
    if (art > 0) {
      const frame = requestAnimationFrame(() => setArt(count => count + 1));
      return () => cancelAnimationFrame(frame);
    }
    const show = (event?: Event) => {
      if (event?.type === 'scroll' && window.scrollY < 1) return;
      setArt(count => Math.max(count, 1));
    };
    const moves = ['scroll', 'pointerdown', 'touchstart', 'keydown', 'wheel'];
    moves.forEach(name => window.addEventListener(name, show, { passive: true }));
    // Already on the move before this ran.
    if (window.scrollY > 0) show();
    return () => moves.forEach(name => window.removeEventListener(name, show));
  }, [art]);
  // What the visitor would like. It decides which work leaves the folder first.
  const [kind, setKind] = useState<Kind | null>(null);
  // Out of sight until the folder opens, so the clay's answer to a press never waits for it.
  const lead = useDeferredValue(kind);
  const work = UPGRADES.blank ? orderFor(lead, showGrid ? 4 : 2, projects) : projects;
  // The job whose picture is on the sheet in the folder. Its card comes out as that sheet.
  const printed = UPGRADES.carry && UPGRADES.blank && lead ? projects.find(({ id }) => id === LEAD[lead]) : undefined;
  // "something else": the first card to leave has the print that is on the sheet in the folder.
  const thumbed = UPGRADES.carry && UPGRADES.hands && lead === 'other' ? work[showGrid ? 1 : 0] : undefined;
  const updateFolderBottom = useCallback((ratio: number) => {
    page.current?.style.setProperty('--folder-bottom-offset', String(ratio - 0.5));
  }, []);
  const openRef = useRef(false);
  const intro = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useLiveCards(list, open && !showGrid);
  const scrollAnchor = useRef<{ scrollY: number; introHeight: number } | null>(null);
  const changeOpen = useCallback((next: boolean) => {
    if (next === openRef.current) return;
    if (next) setArt(projects.length);
    openRef.current = next;
    scrollAnchor.current = { scrollY: window.scrollY, introHeight: intro.current?.offsetHeight ?? 0 };
    setOpen(next);
  }, []);

  const choose = useCallback((next: Kind) => {
    // Never reshuffles work the visitor is looking at.
    if (openRef.current) return;
    setKind(next);
    writeYours({ kind: next });
  }, []);

  // The last sheet can change the choice too. The clay and the order follow once the folder has shut.
  useEffect(() => {
    if (!UPGRADES.yours || open) return;
    const timer = window.setTimeout(() => setKind(now => readYours().kind ?? now), 650);
    return () => window.clearTimeout(timer);
  }, [open]);

  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    if (!anchor || !intro.current) return;
    // Remove the already-travelled morph runway while open. The folder becomes
    // the natural top of the document, with native project scrolling below it.
    // Restore that runway on close, compensating before paint to avoid a jump.
    window.scrollTo({
      top: Math.max(0, anchor.scrollY + intro.current.offsetHeight - anchor.introHeight),
      behavior: 'instant',
    });
    scrollAnchor.current = null;
  }, [open]);

  useLayoutEffect(() => {
    if (heroReset) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [heroReset]);

  useLayoutEffect(() => {
    if (!open || !page.current || !list.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const cells = Array.from(list.current.querySelectorAll('[data-cell]'))
      .map(cell => ({ cell, box: cell.getBoundingClientRect() }));
    const lead = cells[0].box;
    // The list hangs this far below the folder; start just behind its lower edge.
    const gap = parseFloat(getComputedStyle(page.current).getPropertyValue('--project-gap'));
    const bounds = list.current.getBoundingClientRect();
    const fromMiddle = (box: DOMRect) => box.left + box.width / 2 - (bounds.left + bounds.width / 2);
    const columns = Math.abs(fromMiddle(lead)) > 1;
    // As on the grid, one blank sheet leaves the folder and fades into the
    // first project. The rest then drop out from behind it, each passing under
    // the one above, until they lie edge to edge. With two columns the stack
    // starts in the middle and also parts to either side, just ahead of the drop.
    // Once the folder has mostly reached the top.
    const leave = { delay: 300, duration: 520 };
    const across = { delay: leave.delay + leave.duration, duration: 760 };
    const down = { delay: across.delay + (columns ? 200 : 0), duration: 1150 };
    const reveal = { delay: across.delay - 60, duration: 620 };
    const total = down.delay + down.duration;
    const easing = 'cubic-bezier(.45,0,.15,1)';
    const animations = cells.flatMap(({ cell, box }, index) => {
      if (cell.hasAttribute('data-yours-card')) return arriveLast(cell, total - 120);
      // Held to the end, so no cell changes layer while others are moving.
      const zIndex = 4 + cells.length - index;
      const layer = cell.animate([{ zIndex }, { zIndex }], total);
      const slide = cell.animate(
        [{ translate: `${-fromMiddle(box)}px` }, { translate: '0px' }],
        { ...across, easing, fill: 'backwards' },
      );
      if (index === 0) return [
        layer,
        slide,
        cell.animate([{ opacity: 0 }, { opacity: 1 }], { delay: leave.delay, duration: 160, fill: 'backwards' }),
        cell.animate(
          [{ transform: `translateY(${-gap - 16}px)` }, { transform: 'none' }],
          { ...leave, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'backwards' },
        ),
        cell.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { ...reveal, easing: 'ease-in-out', fill: 'backwards', pseudoElement: '::after' },
        ),
      ];
      // A cell taller than the first would show below it, so trim it to fit.
      const spare = Math.max(-1, box.height - lead.height);
      const showing = cell.animate([{ opacity: 0 }, { opacity: 1 }], { delay: across.delay, duration: 1, fill: 'backwards' });
      return [
        layer,
        slide,
        showing,
        cell.animate(
          [
            { transform: `translateY(${lead.top - box.top}px)`, clipPath: `inset(-1px -1px ${spare}px -1px)` },
            { transform: 'none', clipPath: 'inset(-1px)' },
          ],
          { ...down, easing, fill: 'backwards' },
        ),
      ];
    });
    // Resizing should immediately settle the cells into their responsive layout.
    const settle = () => animations.forEach(animation => animation.finish());
    window.addEventListener('resize', settle);
    return () => {
      window.removeEventListener('resize', settle);
      animations.forEach(animation => animation.cancel());
    };
  }, [open]);

  return (
    <main ref={page} className={styles.page} data-purpl-home data-folder-open={open}>
      <PortfolioHeader home onHome={() => {
        // Reset just the hero, retaining the shared header and normal client routing.
        scrollAnchor.current = null;
        openRef.current = false;
        setOpen(false);
        setOpenRequest(0);
        setHeroReset(value => value + 1);
        window.history.replaceState(window.history.state, '', '/');
      }} onWork={() => {
        window.scrollTo({ top: openRef.current ? 0 : heroScrollEnd(), behavior: 'instant' });
        setOpenRequest(value => value + 1);
      }} />

      <div ref={intro} className={styles.intro} data-hero-intro>
        <div className={styles.viewport} data-hero-viewport>
          <div className={styles.modelPosition} data-model-position>
            <PurplModel key={heroReset} onOpenChange={changeOpen} onFolderBottomChange={updateFolderBottom} controls="folder-projects" lockOpenMorph showHint openRequest={openRequest} blank={UPGRADES.blank ? { kind, choose, first: printed?.brand.replace(/\u00a0/g, ' ') } : undefined} />
          </div>
        </div>
      </div>

      <div className={styles.spill} data-open={open} inert={!open} aria-hidden={!open}>
        <div className={styles.spillClip}>
          <section id="folder-projects" className={styles.projects} aria-label="Our work">
            {showGrid ? <ProjectGrid projects={work} open={open} art={art} printed={printed?.id} thumbed={thumbed?.id} /> : <div ref={list} className={styles.list} data-yours={UPGRADES.yours} style={UPGRADES.yours ? { gridTemplateRows: `repeat(${Math.ceil(work.length / 2)}, 1fr)` } : undefined}>
              {work.map((project, index) => (
                <Link
                  key={project.id}
                  {...cardLink(project)}
                  className={styles.card}
                  data-cell
                  {...(project === printed ? sheetOf(project.id) : project === thumbed && THUMBED)}
                  data-tier={tierFor(index)}
                >
                  <span className={styles.artwork} data-live-art={tierFor(index) === 3 ? 'tablet' : ''}>
                    <span className={styles.artScale}>{index < art && (project === printed && SHEET_PAGE[project.id] ? <ImagePreview src={SHEET_PAGE[project.id]} alt="" width={1280} height={800} /> : project.preview)}</span>
                  </span>
                  <span className={styles.copy}>
                    {/* Some names carry non-breaking spaces, too long for a small cell. */}
                    <strong>{project.brand.replace(/\u00a0/g, ' ')}</strong>
                    <small>{project.subtitle ?? project.category}</small>
                  </span>
                  <span className={styles.arrow} aria-hidden="true">↗</span>
                </Link>
              ))}
              {UPGRADES.yours && <YourCard look={styles.card} copy={styles.copy} art={art >= projects.length} />}
            </div>}
          </section>
        </div>
      </div>
      {/* The words under the clay reach lower than the tall fade allows. */}
      <BottomFade short={open || UPGRADES.blank} />
      {!showGrid && <ProjectLinks open={open} pinned />}
      {/* Shutting the folder leaves the page at the end of the scroll, so no cue. */}
      {!open && <ScrollCue startsVisible={!scrollAnchor.current} />}
    </main>
  );
}
