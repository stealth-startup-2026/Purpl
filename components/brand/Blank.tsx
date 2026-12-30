'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KINDS, isKind, labelOf, type Kind } from '@/components/enquiry/b2/sentence';
import { cardLink, projects } from '@/components/work/projects';
import { LEAD } from '@/lib/kinds';
import { readYours } from '@/lib/yours';
import styles from './Blank.module.css';

/** What stands still for those who asked for no movement. */
const FIRST: Kind = 'website';
/** The word while nothing has been asked for and the clay is a pebble: the contact form's own. */
const NOTHING = 'something';
/** The opening show, from the moment the clay can be used: what it becomes, and when. It ends as it began, a pebble and an empty blank. */
const SHOW: { at: number; kind: Kind | null }[] = [
  { at: 900, kind: 'app' },
  { at: 2700, kind: 'planner' },
  { at: 4700, kind: 'website' },
  { at: 8600, kind: null },
];
/** One per page. `useId` differs between server and browser here, because this file loads by itself. */
const ID = 'id-like';
/** Once in a visit, however often the logo brings them back here. */
let played = false;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * "i'd like (the clay) a website". The words around the pebble, which is the
 * missing word: a real select, readable and usable before the 3D arrives.
 */
export function Blank({ chosen, onChoose, ready, morph, face, setShape, preload }: {
  chosen: Kind | null;
  onChoose: (kind: Kind) => void;
  ready: boolean;
  /** 0 is the pebble, 1 the folder. The words leave as it starts to fold. */
  morph: number;
  /** The job whose picture is on the clay. */
  face: Kind | null;
  setShape: (kind: Kind | null) => void;
  preload: (kind: Kind) => void;
}) {
  const select = useRef<HTMLSelectElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState<Kind | null>(null);
  const word: Kind | '' = chosen ?? playing ?? '';
  const hidden = morph > 0.12;

  useEffect(() => { setShape(chosen ?? playing); }, [chosen, playing, setShape]);

  // A choice made before the scripts woke up still counts; so does an earlier one in this visit.
  const choose = useRef(onChoose);
  choose.current = onChoose;
  useEffect(() => {
    const early = select.current?.value ?? '';
    const known = isKind(early) ? early : readYours().kind;
    if (known) choose.current(known);
  }, []);

  const stopped = useRef(false);
  /** The show stays on whatever it had got to. */
  const stop = useCallback(() => { stopped.current = true; }, []);
  useEffect(() => {
    const onScroll = () => { if (window.scrollY > 2) stop(); };
    // On the way up, so a press on the menu is read before the word changes back.
    const inputs = ['pointerdown', 'touchstart', 'keydown', 'wheel'];
    inputs.forEach(name => window.addEventListener(name, stop, { passive: true }));
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      inputs.forEach(name => window.removeEventListener(name, stop));
      window.removeEventListener('scroll', onScroll);
    };
  }, [stop]);

  useEffect(() => {
    if (!ready || chosen || played || stopped.current || reducedMotion()) return;
    const timers = SHOW.map(({ at, kind }) => window.setTimeout(() => {
      if (stopped.current) return;
      played = true;
      setPlaying(kind);
    }, at));
    timers.push(window.setTimeout(() => {
      if (!stopped.current) SHOW.forEach(({ kind }) => { if (kind) preload(kind); });
    }, 100));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [ready, chosen, preload]);

  // No show then, but still something purpl makes.
  useEffect(() => { if (ready && !chosen && !playing && reducedMotion()) setPlaying(FIRST); }, [ready, chosen, playing]);

  const pressed = useRef<Kind | ''>(word);
  // What a new menu shows by itself. The logo builds a new one with the choice already made.
  const last = useRef<Kind | ''>('');
  useLayoutEffect(() => {
    // Not while nothing is chosen: the menu may already hold a choice made before this woke up.
    if (last.current === word) return;
    last.current = word;
    if (select.current) select.current.value = word;
    if (!reducedMotion()) line.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  }, [word]);

  const job = face && projects.find(project => project.id === LEAD[face]);
  return (
    <div
      className={styles.blank}
      data-blank
      data-hidden={hidden}
      inert={hidden}
      style={{ opacity: Math.max(0, 1 - morph * 9) }}
    >
      <label htmlFor={ID} className={styles.before}>i&rsquo;d like</label>
      <div className={styles.after}>
        <div ref={line} className={styles.line}>
          <select
            ref={select}
            id={ID}
            className={styles.word}
            // No default given: React would put it back over a choice made before it
            // woke up. The first option is the empty one anyway.
            autoComplete="off"
            // Opening the menu takes the word as it stands, since picking the
            // word already showing tells the page nothing. A swipe that starts
            // here sends no mousedown, so it only scrolls.
            onPointerDown={() => { pressed.current = word; }}
            onMouseDown={() => { if (!chosen && pressed.current) onChoose(pressed.current); }}
            onKeyDown={event => { if (!chosen && word && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) onChoose(word); }}
            onChange={event => { if (isKind(event.target.value)) onChoose(event.target.value); }}
          >
            {/* Not disabled: browsers would then show the next one by themselves. */}
            <option value="" hidden>{NOTHING}</option>
            {KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
          </select>
          {/* The same words unseen, so the line and the arrow can follow them. */}
          <span className={styles.twin} aria-hidden="true"><i>{labelOf(word) || NOTHING}</i><ChevronDown strokeWidth={1.8} /></span>
        </div>
        <span className={styles.job}>
          {job && <Link {...cardLink(job)}>{job.brand}</Link>}
        </span>
      </div>
    </div>
  );
}
