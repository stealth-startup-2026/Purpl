'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KINDS, isKind, labelOf, type Kind } from '@/components/enquiry/b2/sentence';
import { cardLink, projects, type Project } from '@/components/work/projects';
import { LEAD } from '@/lib/kinds';
import { UPGRADES } from '@/lib/upgrades';
import { readYours } from '@/lib/yours';
import { WordMenu, useLive } from './WordMenu';
import styles from './Blank.module.css';

/** The jobs named under the blank, one for each kind that has one. */
const NAMED = KINDS.map(({ kind }) => projects.find(({ id }) => id === LEAD[kind])).filter((job): job is Project => !!job);

/** What stands still for those who asked for no movement. */
const FIRST: Kind = 'website';
/** The word while nothing has been asked for and the clay is a pebble: the contact form's own. */
const NOTHING = 'something';
/** The opening show, from the moment the clay can be used: what it becomes, and when. It ends as it began, a pebble and an empty blank. */
const SHOW: { at: number; kind: Kind | null }[] = [
  { at: 900, kind: 'app' },
  { at: 2700, kind: 'planner' },
  // The planner's room takes longer to stand up, and has to be seen when it does. The show is no longer for it.
  { at: UPGRADES.room && UPGRADES.room3d ? 5400 : 4700, kind: 'website' },
  { at: 8600, kind: null },
];
/** The words never wait longer than this for the clay. */
const PATIENCE = 1500;
/** One per page. `useId` differs between server and browser here, because this file loads by itself. */
const ID = 'id-like';
/** Once in a visit, however often the logo brings them back here. */
let played = false;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * "i'd like (the clay) a website". The words around the pebble, which is the
 * missing word: a real select, readable and usable before the 3D arrives.
 */
export function Blank({ chosen, onChoose, ready, morph, face, hasClay, setShape, preload, onList }: {
  chosen: Kind | null;
  onChoose: (kind: Kind) => void;
  ready: boolean;
  /** 0 is the pebble, 1 the folder. The words leave as it starts to fold. */
  morph: number;
  /** What the clay has turned into, and whether its job's picture is on it. */
  face: { kind: Kind | null; pictured: boolean };
  /** Whether there is clay that can turn. Without it the words work alone. */
  hasClay: () => boolean;
  setShape: (kind: Kind | null) => void;
  preload: (kind: Kind) => void;
  /** The list is out, so a choice is coming. */
  onList: () => void;
}) {
  const select = useRef<HTMLSelectElement>(null);
  /** Once the scripts are awake the site's own list lies over the plain menu, which goes on showing the word. */
  const live = useLive();
  const words = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState<Kind | null>(null);
  /** What the clay has been asked for. */
  const wanted: Kind | '' = chosen ?? playing ?? '';
  /** The word that is up. It changes when the clay does. */
  const [word, setWord] = useState<Kind | ''>('');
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

  // The clay takes a moment to let go of what it was. The old words leave with the
  // old picture, and the new ones come as it starts on its new shape.
  const turned = face.kind ?? '';
  /** The old word on its way out. A quick second choice lets it go on: it must not come back in between. */
  const fading = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    if (word === wanted) {
      fading.current?.cancel();
      fading.current = null;
      return;
    }
    if (reducedMotion() || !hasClay() || turned === wanted) { setWord(wanted); return; }
    // Picked from the menu itself, the new word is already in it.
    const already = select.current?.value === wanted;
    if (already) fading.current?.finish();
    const leave = fading.current ?? words.current?.animate([{ opacity: already ? 0 : 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    if (UPGRADES.hands) fading.current = leave ?? null;
    const timer = window.setTimeout(() => setWord(wanted), PATIENCE);
    return () => { window.clearTimeout(timer); if (!UPGRADES.hands) leave?.cancel(); };
  }, [word, wanted, turned, hasClay]);

  /** Touched in the middle of a change, the menu already holds the coming word. */
  const catchUp = () => { if (wanted && select.current) select.current.value = wanted; };
  const pressed = useRef<Kind | ''>(wanted);
  // What a new menu shows by itself. The logo builds a new one with the choice already made.
  const last = useRef<Kind | ''>('');
  useLayoutEffect(() => {
    // Not while nothing is chosen: the menu may already hold a choice made before this woke up.
    if (last.current === word) return;
    last.current = word;
    if (select.current) select.current.value = word;
    if (!reducedMotion()) words.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }, [word]);

  const job = (face.kind && face.pictured && NAMED.find(({ id }) => id === LEAD[face.kind!])) || undefined;
  // "like" stays where it is. Only the name after it rolls down to the next one.
  const [names, setNames] = useState<{ now?: Project; was?: Project }>({});
  if (job !== names.now) setNames({ now: job, was: names.now ?? names.was });
  // No "like" once the word is one that has no job to name.
  const like = !!job || (!!names.was && !!word && !!LEAD[word]);
  // The room is as wide as the name in it, so the pair stays in the middle; it eases to the next name's width.
  const roll = useRef<HTMLSpanElement>(null);
  const sized = useRef(false);
  useLayoutEffect(() => {
    const room = roll.current;
    const name = room?.querySelector('a');
    if (!room) { sized.current = false; return; }
    if (!name) return;
    room.style.transition = sized.current ? '' : 'none';
    room.style.width = `${name.offsetWidth}px`;
    sized.current = true;
  }, [job, like]);
  return (
    <div
      className={styles.blank}
      data-blank
      data-hidden={hidden}
      inert={hidden}
      style={{ opacity: UPGRADES.carry ? `calc(${Math.max(0, 1 - morph * 9)} * var(--words, 1))` : Math.max(0, 1 - morph * 9) }}
    >
      <label htmlFor={ID} className={styles.before}>i&rsquo;d like</label>
      <div ref={words} className={styles.after}>
        <div className={styles.line}>
          <select
            ref={select}
            id={live ? undefined : ID}
            className={styles.word}
            inert={live}
            // No default given: React would put it back over a choice made before it
            // woke up. The first option is the empty one anyway.
            autoComplete="off"
            // Opening the menu takes the word as it stands, since picking the
            // word already showing tells the page nothing. A swipe that starts
            // here sends no mousedown, so it only scrolls.
            onPointerDown={() => { catchUp(); pressed.current = wanted; }}
            onMouseDown={() => { if (!chosen && pressed.current) onChoose(pressed.current); }}
            onKeyDown={event => { catchUp(); if (!chosen && wanted && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) onChoose(wanted); }}
            onChange={event => { if (isKind(event.target.value)) onChoose(event.target.value); }}
          >
            {/* Not disabled: browsers would then show the next one by themselves. */}
            <option value="" hidden>{NOTHING}</option>
            {KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
          </select>
          {live && (
            <WordMenu
              id={ID}
              value={wanted}
              said="i'd like"
              // Opening the list takes the word as it stands, as the plain menu does.
              onOpen={() => { onList(); catchUp(); if (!chosen && wanted) onChoose(wanted); }}
              // The word is in the blank at once, as if picked from the plain menu.
              onPick={kind => { if (select.current) select.current.value = kind; onChoose(kind); }}
            />
          )}
          {/* The same words unseen, so the line and the arrow can follow them. */}
          <span className={styles.twin} aria-hidden="true"><i>{labelOf(word) || NOTHING}</i><ChevronDown strokeWidth={1.8} /></span>
        </div>
        <span className={styles.job}>
          {like && (
            <span className={styles.eg}>
              <span className={styles.like}>like</span>
              <span className={styles.roll} ref={roll}>
                {names.was && names.was !== job && <span key={`was-${names.was.id}`} className={styles.was} aria-hidden="true">{names.was.brand}</span>}
                {job && <Link key={job.id} {...cardLink(job)}>{job.brand}</Link>}
              </span>
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
