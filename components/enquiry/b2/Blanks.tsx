'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Press, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { KINDS, LIMIT, labelOf, type Problem } from './sentence';
import type { FieldProps } from './useEnquiry';
import styles from './Enquiry.module.css';

const SAY: Record<Problem, string> = { missing: 'needed', 'not-email': 'needs an @', email: 'unfinished' };
/** The smallest an answer is set to stay on its line. Below 16 px an iPhone zooms the page in. */
const SMALLEST = 17;

type BlankProps = FieldProps & {
  /** The page's own words before the blank. */
  word: string;
  /** What a screen reader hears after them. */
  label: string;
};

/** One line of the sentence. The page's words are part of the target: tapping them goes to the blank. */
function Row({ id, field, word, problem, noted, children, under, onPress }: { id: string; field: string; word: string; problem?: Problem; noted: boolean; children: ReactNode; /** Hangs below the whole line. */ under?: ReactNode; /** For a line that is pressed, not typed in. */ onPress?: (event: Press<HTMLElement>) => void }) {
  // Printed for one blank at a time, but always there to be read out.
  return (
    <div className={styles.row} data-row={field} data-problem={noted ? problem : undefined} data-open={under ? '' : undefined} onPointerDown={onPress}>
      {/* Pressing the words of such a line must not take the focus off it: the list would shut and open again. */}
      <label htmlFor={id} onMouseDown={onPress && (event => event.preventDefault())}>{word}</label>
      <span className={styles.blank}>
        {children}
        <span id={`${id}-note`} className={noted ? styles.problem : styles.unseen}>{problem && SAY[problem]}</span>
      </span>
      {under}
    </div>
  );
}

/**
 * Sets an answer smaller when it is too long for its line. `measure` gives its
 * length and the room there is, at full size. With `under`, one that would have
 * to be too small to stay beside the page's words gets the whole width below them.
 */
function useOneLine(measure: () => [number, number] | null, on: () => HTMLElement | null, again: unknown, under = false) {
  const fit = useCallback(() => {
    const element = on();
    if (!element) return;
    const row = element.closest<HTMLElement>('[data-row]');
    element.style.removeProperty('--share');
    if (under && row) delete row.dataset.under;
    let sizes = measure();
    if (!sizes || !sizes[1] || sizes[0] <= sizes[1]) return;
    const full = parseFloat(getComputedStyle(element).fontSize);
    if (under && row && full * sizes[1] / sizes[0] < SMALLEST) {
      row.dataset.under = '';
      sizes = measure();
      if (!sizes || sizes[0] <= sizes[1]) return;
    }
    // As a share of the full size, not in px: a browser set to enlarge text alone would enlarge a px size a second time.
    element.style.setProperty('--share', `${Math.max(SMALLEST, Math.floor(full * sizes[1] / sizes[0] * 2) / 2) / full}`);
  }, [measure, on, under]);
  useLayoutEffect(fit, [fit, again]);
  useEffect(() => {
    document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);
}

/**
 * A blank to type in. `grow` wraps long answers onto new lines (for "for" and
 * "the hard part is"); name and email stay one line so that autofill works.
 */
export function TextBlank({ field, value, problem, noted, onAnswer, onNext, word, label, open, grow = false, last = false }: BlankProps & { value: string; open: boolean; grow?: boolean; last?: boolean }) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null), line = useRef<HTMLInputElement>(null);
  const fit = useCallback(() => {
    const box = area.current, row = box?.closest<HTMLElement>('[data-row]');
    if (!box || !row) return;
    const tall = () => {
      if (CSS.supports('field-sizing', 'content')) return box.offsetHeight;
      box.style.height = 'auto';
      if (box.scrollHeight) box.style.height = `${box.scrollHeight}px`;
      return box.scrollHeight;
    };
    // An answer too long for the space after "the hard part is" gets the whole width under it. So does any answer when that space has no room for two letters, as with the text alone enlarged.
    delete row.dataset.under;
    const style = getComputedStyle(box);
    if (last && (tall() > parseFloat(style.minHeight) + 4 || box.clientWidth < 2 * parseFloat(style.fontSize))) row.dataset.under = '';
    tall();
  }, [last]);
  useLayoutEffect(() => {
    if (!grow || !open) return;
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit, grow, open, value]);
  useOneLine(
    useCallback(() => (line.current ? [line.current.scrollWidth, line.current.clientWidth] : null), []),
    useCallback(() => line.current, []),
    `${open} ${value}`,
    field === 'email',
  );

  const shared = {
    id,
    name: field,
    className: styles.control,
    maxLength: LIMIT[field],
    // Never seen. It lets the CSS tell a filled blank from an empty one, autofill included.
    placeholder: ' ',
    enterKeyHint: last ? 'done' as const : 'next' as const,
    'aria-label': `${word}: ${label}`,
    // Said out loud either way: left out, Chromium calls an empty required blank invalid before anyone has touched it.
    'aria-invalid': Boolean(problem),
    'aria-describedby': `${id}-note`,
    onKeyDown: onNext,
  };
  return (
    <Row id={id} field={field} word={word} problem={problem} noted={noted}>
      {grow ? (
        <textarea
          {...shared}
          ref={area}
          rows={1}
          autoComplete="off"
          required={field === 'who'}
          onChange={event => onAnswer(field, event.target.value, false)}
          onBlur={event => onAnswer(field, event.target.value, true)}
        />
      ) : (
        <input
          {...shared}
          ref={line}
          type={field === 'email' ? 'email' : 'text'}
          autoComplete={field === 'email' ? 'email' : 'name'}
          autoCapitalize={field === 'email' ? 'none' : 'words'}
          spellCheck={false}
          required
          onChange={event => onAnswer(field, event.target.value, false)}
          // Firefox leaves a long answer scrolled to its end, which hides its start and the dots that say it goes on.
          onBlur={event => { event.target.scrollLeft = 0; onAnswer(field, event.target.value, true); }}
        />
      )}
    </Row>
  );
}

/** The choice as a word in the sentence. It opens the site's own list under the line, the same on every phone and computer. */
export function PickBlank({ field, value, problem, noted, onAnswer, word, label, open }: BlankProps & { value: string; open: boolean }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null), twin = useRef<HTMLSpanElement>(null);
  /** The list is down, and which choice the arrow keys are on. */
  const [down, setDown] = useState(false), [on, setOn] = useState(0);
  /** What has been typed towards a choice, and whether the mark was put where it is by the keys. */
  const typed = useRef({ letters: '', at: 0 }), byKeys = useRef(false);
  /** Where the last press on the line or its words landed. */
  const pressed = useRef<[number, number] | null>(null);
  const shown = labelOf(value) || 'something';
  useOneLine(
    useCallback(() => {
      const element = twin.current;
      return element ? [element.offsetWidth, element.parentElement!.clientWidth] : null;
    }, []),
    useCallback(() => twin.current?.parentElement ?? null, []),
    `${open} ${shown}`,
  );
  // Nothing is marked until something has been chosen, or the arrow keys are used.
  const drop = () => { typed.current.letters = ''; byKeys.current = false; setOn(KINDS.findIndex(({ kind }) => kind === value)); setDown(true); };
  const pick = (kind: string) => {
    setDown(false); onAnswer(field, kind, false); onAnswer(field, kind, true);
    // In a short window the list is reached by scrolling, which can leave its own line under what is pinned above. It comes back out.
    requestAnimationFrame(() => button.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };
  // The list comes into view, and a press anywhere else puts it away.
  useEffect(() => {
    if (!down) return;
    const box = list.current, line = button.current;
    /** With its top this far down the window, the list ends above the window's foot. Where all of it will not fit it scrolls, and stops halfway down a choice so that it can be seen to go on. */
    const fit = (top: number) => {
      if (!box) return;
      box.style.maxHeight = '';
      const most = window.innerHeight - 16 - top, rows = [...box.children] as HTMLElement[];
      if (box.offsetHeight <= most) return;
      const cut = rows.filter(row => row.offsetTop + row.offsetHeight / 2 <= most).pop() ?? rows[1];
      box.style.maxHeight = `${cut.offsetTop + cut.offsetHeight / 2 + box.offsetHeight - box.clientHeight}px`;
    };
    const again = () => { if (box) fit(box.getBoundingClientRect().top); };
    if (box && line) {
      // Down far enough to see the whole list, but never so far that the line itself goes under what is pinned above it.
      const need = box.getBoundingClientRect().bottom + 16 - window.innerHeight, room = line.getBoundingClientRect().top - (parseFloat(getComputedStyle(line).scrollMarginTop) || 0), by = Math.max(0, Math.min(need, room));
      fit(box.getBoundingClientRect().top - by);
      if (by) window.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      // A choice made earlier is in sight when the list comes down.
      const chosen = box.querySelector<HTMLElement>('[aria-selected="true"]');
      if (chosen) box.scrollTop = chosen.offsetTop + chosen.offsetHeight - box.clientHeight;
    }
    const away = (event: PointerEvent) => { if (!button.current?.closest('[data-row]')?.contains(event.target as Node)) setDown(false); };
    document.addEventListener('pointerdown', away);
    window.addEventListener('resize', again);
    // A phone's keyboard going away moves the line, and with it the list, without a resize of the window.
    window.visualViewport?.addEventListener('resize', again);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('resize', again); window.visualViewport?.removeEventListener('resize', again); };
  }, [down]);
  // The choice the keys are on is brought into view, in the list and on the page.
  useEffect(() => {
    if (down && byKeys.current && on >= 0) list.current?.children[on]?.scrollIntoView({ block: 'nearest' });
  }, [down, on]);
  // A press that came before the script ran still opens the list: the line has the focus, and not from the keyboard.
  useEffect(() => {
    try { if (button.current?.matches(':focus:not(:focus-visible)')) { setOn(-1); setDown(true); } } catch { /* a browser too old to say how it got the focus */ }
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event, last = KINDS.length - 1;
    const letter = key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;
    if (!down) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') { event.preventDefault(); return drop(); }
      // Typing opens it too, and goes on below to the choice being spelt.
      if (!letter) return;
      drop();
    }
    if (key === 'Escape') return setDown(false);
    // Tab moves on, and takes the choice the keys were on with it.
    if (key === 'Tab') return down && byKeys.current && on >= 0 ? pick(KINDS[on].kind) : setDown(false);
    const now = Date.now(), spelling = !!typed.current.letters && now - typed.current.at < 700;
    // A space in the middle of typing is one more letter. Otherwise it presses, as Enter does.
    if (key === 'Enter' || (key === ' ' && !spelling)) { event.preventDefault(); return on < 0 ? setDown(false) : pick(KINDS[on].kind); }
    const to = key === 'ArrowDown' ? Math.min(last, on + 1) : key === 'ArrowUp' ? (on < 0 ? last : Math.max(0, on - 1)) : key === 'Home' ? 0 : key === 'End' ? last : -1;
    if (to >= 0) { event.preventDefault(); byKeys.current = true; return setOn(to); }
    if (!letter) return;
    // Typing goes to the choice that starts with those letters, with or without its "a".
    event.preventDefault();
    const letters = (spelling ? typed.current.letters : '') + key.toLowerCase();
    typed.current = { letters, at: now };
    const found = KINDS.findIndex(({ label: words }) => [words, words.replace(/^an? /, '')].some(text => text.toLowerCase().startsWith(letters)));
    if (found >= 0) { byKeys.current = true; setOn(found); }
  };
  // The page glides up as the list opens, which can put a choice under a pointer that has not moved. A second press there is a press on the line, not a choice.
  const same = ({ clientX, clientY }: { clientX: number; clientY: number }) => !!pressed.current && Math.abs(clientX - pressed.current[0]) < 2 && Math.abs(clientY - pressed.current[1]) < 2;
  const menu = down && open && (
    // Pressing a choice must not take the focus, and with it the highlight, off the line.
    <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className={styles.menu} onMouseDown={event => event.preventDefault()}>
      {KINDS.map(({ kind, label: words }, index) => (
        <li key={kind} id={`${id}-${kind}`} role="option" aria-selected={kind === value} data-kind={kind} data-on={index === on || undefined} onPointerMove={event => { if (!same(event)) pressed.current = null; byKeys.current = false; setOn(index); }} onClick={event => { if (same(event)) return setDown(false); pick(kind); button.current?.focus({ preventScroll: true }); }}>
          {words}{kind === value && <Check strokeWidth={2} aria-hidden="true" />}
        </li>
      ))}
    </ul>
  );
  return (
    <Row id={id} field={field} word={word} problem={problem} noted={noted} under={menu} onPress={event => { if (!list.current?.contains(event.target as Node)) pressed.current = [event.clientX, event.clientY]; }}>
      <button
        ref={button}
        type="button"
        id={id}
        name={field}
        // Said outright, because Safari leaves a plain button out of the Tab order and takes the focus off it when it is pressed.
        tabIndex={0}
        className={styles.control}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={down}
        aria-controls={`${id}-list`}
        aria-activedescendant={down && on >= 0 ? `${id}-${KINDS[on].kind}` : undefined}
        aria-label={`${word}: ${label}`}
        aria-required="true"
        aria-invalid={Boolean(problem)}
        aria-describedby={`${id}-note`}
        data-empty={value ? undefined : ''}
        // Safari does not give a pressed button the focus, and the line's highlight follows the focus.
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); if (down) setDown(false); else drop(); }}
        onKeyDown={onKeyDown}
        // Some browsers press a button when the space bar comes up, whatever was done on its way down.
        onKeyUp={event => { if (event.key === ' ') event.preventDefault(); }}
        onBlur={() => setDown(false)}
      >
        {shown}
      </button>
      {/* The same words unseen, so the arrow and the line can follow them. */}
      <span ref={twin} className={styles.twin} data-down={down || undefined} aria-hidden="true"><i>{shown}</i><ChevronDown strokeWidth={2} /></span>
      {/* What the form reads. It comes after the button, which is the one that takes the focus. */}
      <input type="hidden" name={field} value={value} />
    </Row>
  );
}
