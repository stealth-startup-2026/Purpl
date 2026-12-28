'use client';

import Link from 'next/link';
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { projects } from '@/components/work/projects';
import { ProjectGrid } from '@/components/work/ProjectGrid';
import { ProjectLinks } from '@/components/work/ProjectLinks';
import { PurplModel } from './PurplModel';
import { ScrollCue } from './ScrollCue';
import { BottomFade, PortfolioHeader } from './PortfolioChrome';
import { heroScrollEnd } from './heroScroll';
import { useHeroViewport } from './useHeroViewport';
import { useLiveCards } from './useLiveCards';
import styles from './FolderPortfolio.module.css';

const FEATURED_COUNT = 5;
// The list keeps the shared order except for 3D Rendering, which comes third.
// The grid isn't affected: there the shared order decides each card's cell.
const RENDERING_PLACE = 2;
const listProjects = projects.filter(project => project.id !== '3d-rendering');
listProjects.splice(RENDERING_PLACE, 0, ...projects.filter(project => project.id === '3d-rendering'));
const featuredProjects = listProjects.slice(0, FEATURED_COUNT);
const moreProjects = listProjects.slice(FEATURED_COUNT);
// How purple a cell's border is, as on the grid: 1 is the strongest.
const listTier = (place: number) => place < 3 ? 1 : place < FEATURED_COUNT ? 2 : 3;

// Wide screens open the folder into the project grid; narrower ones keep the
// list. Matches the grid's media query in the CSS.
const GRID_QUERY = '(min-width: 1024px)';
function subscribeToGrid(onChange: () => void) {
  const query = window.matchMedia(GRID_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function FolderPortfolio() {
  const showGrid = useSyncExternalStore(subscribeToGrid, () => window.matchMedia(GRID_QUERY).matches, () => false);
  const [open, setOpen] = useState(false);
  const [openRequest, setOpenRequest] = useState(0);
  const [heroReset, setHeroReset] = useState(0);
  const page = useRef<HTMLElement>(null);
  useHeroViewport(page);
  useLayoutEffect(() => {
    if (window.location.hash !== '#folder-projects') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    window.scrollTo({ top: heroScrollEnd(), behavior: 'instant' });
    setOpenRequest(1);
    // The hash is a one-off request to open the folder. Drop it once honoured,
    // so the address bar stops claiming it and a reload starts from the hero.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, []);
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
    openRef.current = next;
    scrollAnchor.current = { scrollY: window.scrollY, introHeight: intro.current?.offsetHeight ?? 0 };
    setOpen(next);
  }, []);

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
      return [
        layer,
        slide,
        cell.animate([{ opacity: 0 }, { opacity: 1 }], { delay: across.delay, duration: 1, fill: 'backwards' }),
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
          <div className={styles.modelPosition}>
            <PurplModel key={heroReset} onOpenChange={changeOpen} onFolderBottomChange={updateFolderBottom} controls="folder-projects" lockOpenMorph showHint openRequest={openRequest} />
          </div>
        </div>
      </div>

      <div className={styles.spill} data-open={open} inert={!open} aria-hidden={!open}>
        <div className={styles.spillClip}>
          <section id="folder-projects" className={styles.projects} aria-label="Our work">
            {showGrid ? <ProjectGrid projects={projects} open={open} /> : <div ref={list} className={styles.list}>
            <div className={styles.featured} aria-label="Featured projects">
              {featuredProjects.map((project, index) => (
                <Link
                  key={project.id}
                  href={`/${project.id}`}
                  scroll={false}
                  aria-label={`View ${project.brand} project`}
                  className={styles.card}
                  data-cell
                  data-tier={listTier(index)}
                >
                  <div className={styles.artwork} data-live-art>{project.preview}</div>
                  <div className={styles.cardCopy}>
                    <div className={styles.cardHeading}>
                      <h2>
                        {project.brand}
                        {project.subtitle && <span className={styles.subtitle}>{project.subtitle}</span>}
                      </h2>
                      <span aria-hidden="true">↗</span>
                    </div>
                    <p>{project.description}</p>
                  </div>
                </Link>
              ))}
            </div>
            <div className={styles.more} aria-label="More projects">
              {moreProjects.map((project, index) => (
                <Link
                  key={project.id}
                  href={`/${project.id}`}
                  scroll={false}
                  aria-label={`View ${project.brand} project`}
                  className={styles.row}
                  data-cell
                  data-tier={listTier(index + FEATURED_COUNT)}
                >
                  <span className={styles.rowPreview} data-live-art="tablet"><span className={styles.rowPreviewScale}>{project.preview}</span></span>
                  <span className={styles.rowCopy}>
                    <strong>
                      {project.brand}
                      {project.subtitle && <span className={styles.subtitle}>{project.subtitle}</span>}
                    </strong>
                    <small>{project.category}</small>
                  </span>
                  <span className={styles.rowArrow} aria-hidden="true">↗</span>
                </Link>
              ))}
            </div>
            </div>}
          </section>
        </div>
      </div>
      <BottomFade short={open} />
      {!showGrid && <ProjectLinks open={open} pinned />}
      {!open && <ScrollCue />}
    </main>
  );
}
