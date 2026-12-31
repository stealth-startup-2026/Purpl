'use client';

import Image from 'next/image';
import { Pointer } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KINDS, labelOf, type Kind } from '@/components/enquiry/b2/sentence';
import { UPGRADES } from '@/lib/upgrades';
import { usePurplModel } from './usePurplModel';
import styles from './PurplModel.module.css';

const Blank = dynamic(() => import('./Blank').then(module => module.Blank));

/** Self-contained model and interactions. The parent provides the scroll space. */
export function PurplModel({ onOpenChange, onFolderBottomChange, controls, lockOpenMorph = false, showHint = false, openRequest = 0, blank }: { blank?: { kind: Kind | null; choose: (kind: Kind) => void; /** The job that leaves the folder first, by name. */ first?: string }; onOpenChange?: (open: boolean) => void; onFolderBottomChange?: (ratio: number) => void; controls?: string; lockOpenMorph?: boolean; showHint?: boolean; openRequest?: number }) {
  // With `blank`, the clay is one of the six things purpl makes, and a press or an arrow key goes to the next.
  const [face, setFace] = useState<{ kind: Kind | null; pictured: boolean; movable: boolean }>({ kind: null, pictured: false, movable: false });
  /** Said aloud by a screen reader after a press or an arrow key, since nothing else tells it the clay has changed. */
  const [said, setSaid] = useState('');
  const step = (by: number) => {
    if (!blank) return;
    const now = blank.kind ?? settings.current.shape;
    const from = now ? KINDS.findIndex(({ kind }) => kind === now) : by > 0 ? -1 : 0;
    const { kind, label } = KINDS[(from + by + KINDS.length) % KINDS.length];
    blank.choose(kind);
    setSaid(label);
  };
  const { host, settings, clay, status, morph, setMorph, folderOpen, setFolderOpen } = usePurplModel({ lockOpenMorph, onFolderBottomChange, clayEvents: blank && { onTap: () => step(1), onFace: (kind, pictured, movable) => setFace({ kind, pictured, movable }) } });
  const setShape = useCallback((kind: Kind | null) => { settings.current.shape = kind; }, [settings]);
  // What the opening show stopped on is not a choice, and does not go into the folder.
  const chosen = blank?.kind ?? null;
  useEffect(() => { settings.current.carried = chosen; }, [chosen, settings]);
  const preload = useCallback((kind: Kind) => { clay.current?.load(kind); }, [clay]);
  const wake = useCallback(() => { clay.current?.wake(); }, [clay]);
  const hasClay = useCallback(() => Boolean(clay.current), [clay]);
  const isFolder = morph > 0.9;
  const ready = status === 'Drag to explore the shape';
  // Shown with or without the 3D, so the end of the scroll always leads somewhere.
  const hintVisible = isFolder && !folderOpen;
  const dragHint = useRef<HTMLSpanElement>(null);
  const changeOpen = useRef(onOpenChange);
  changeOpen.current = onOpenChange;
  useEffect(() => { changeOpen.current?.(folderOpen); }, [folderOpen]);
  useEffect(() => {
    if (!openRequest) return;
    settings.current.manualMorph = true;
    settings.current.morph = 1;
    settings.current.folderOpen = true;
    setMorph(1);
    setFolderOpen(true);
  }, [openRequest, settings, setMorph, setFolderOpen]);

  useEffect(() => {
    const surface = host.current;
    const label = dragHint.current;
    if (!surface || !label) return;
    const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const hide = () => { label.dataset.visible = 'false'; };
    const follow = (event: PointerEvent) => {
      if (!ready || isFolder || folderOpen || !desktopPointer.matches
        || event.pointerType !== 'mouse' || event.buttons !== 0) {
        hide();
        return;
      }
      const bounds = surface.getBoundingClientRect();
      // Write only the label's transform, without rendering React on every move.
      label.style.transform = `translate3d(${event.clientX - bounds.left + 16}px, ${event.clientY - bounds.top + 20}px, 0)`;
      label.dataset.visible = 'true';
    };
    hide();
    surface.addEventListener('pointerenter', follow);
    surface.addEventListener('pointermove', follow);
    surface.addEventListener('pointerleave', hide);
    surface.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('blur', hide);
    desktopPointer.addEventListener('change', hide);
    return () => {
      hide();
      surface.removeEventListener('pointerenter', follow);
      surface.removeEventListener('pointermove', follow);
      surface.removeEventListener('pointerleave', hide);
      surface.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide);
      window.removeEventListener('blur', hide);
      desktopPointer.removeEventListener('change', hide);
    };
  }, [host, ready, isFolder, folderOpen]);

  return (
    <div className={styles.model}>
      {!ready && <Image src="/brand/purpl_grain_transparent.png" alt="" fill sizes="(max-width: 640px) 90vw, 620px" className={styles.fallback} priority />}
      <div
        ref={host}
        className={styles.canvas}
        data-between={(UPGRADES.room3d && blank && !isFolder) || undefined}
        tabIndex={0}
        role="button"
        aria-label={isFolder ? `${folderOpen ? 'Close' : 'Open'} project folder. Drag to rotate.` : `Purpl logo${blank?.kind ? `, now ${labelOf(blank.kind)}` : ''}. Scroll or press Enter to form a folder. ${blank ? 'Left and right arrow keys change what it is. ' : ''}${UPGRADES.room && face.movable ? UPGRADES.room3d ? 'Shift and arrow keys move the shelves, Shift and Enter turns them, Shift and Space takes the next piece. ' : 'Shift and arrow keys move the chair, Shift and Enter turns it. ' : ''}Drag to rotate.`}
        aria-expanded={isFolder ? folderOpen : undefined}
        aria-controls={controls}
        onKeyDown={event => {
          // On the planner, shift makes a key the chair's.
          const told = UPGRADES.room && blank && event.shiftKey && morph < 0.1 ? clay.current?.key(event.key) ?? null : null;
          if (told !== null) {
            event.preventDefault();
            setSaid(told);
            return;
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            settings.current.manualMorph = true;
            if (!isFolder) {
              settings.current.morph = 1;
              setMorph(1);
            } else {
              settings.current.folderOpen = !folderOpen;
              setFolderOpen(!folderOpen);
            }
          }
          if (blank && morph < 0.1 && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
            event.preventDefault();
            step(event.key === 'ArrowRight' ? 1 : -1);
          }
          if (event.key === 'Escape') {
            settings.current.reset += 1;
            settings.current.folderOpen = false;
            setFolderOpen(false);
          }
        }}
      >
        <div className={styles.hitArea} data-model-hit-area aria-hidden="true" />
        {/* It still drags, but the first thing to do is press it. */}
        {!blank && <span ref={dragHint} className={styles.dragHint} aria-hidden="true">drag me</span>}
      </div>
      {blank && <span role="status" className={styles.unseen}>{said}</span>}
      {blank && <Blank chosen={blank.kind} onChoose={blank.choose} ready={ready} morph={morph} face={face} hasClay={hasClay} setShape={setShape} preload={preload} onList={wake} />}
      {showHint && (
        <button
          type="button"
          className={styles.hint}
          data-visible={hintVisible}
          data-flat={UPGRADES.base && !ready}
          data-shadow={UPGRADES.blank && Boolean(blank)}
          data-still={!ready}
          aria-hidden={!hintVisible}
          aria-label={`Open folder to view our work${UPGRADES.carry && blank?.first ? `, ${blank.first} first` : ''}`}
          aria-controls={controls}
          disabled={!hintVisible}
          tabIndex={hintVisible ? 0 : -1}
          onClick={() => {
            settings.current.folderOpen = true;
            setFolderOpen(true);
          }}
        >
          <span>open to explore</span>
          <Pointer size={20} strokeWidth={1.4} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
