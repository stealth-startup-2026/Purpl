'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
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
function Row({ id, field, word, problem, noted, children }: { id: string; field: string; word: string; problem?: Problem; noted: boolean; children: ReactNode }) {
  // Printed for one blank at a time, but always there to be read out.
  return (
    <div className={styles.row} data-row={field} data-problem={noted ? problem : undefined}>
      <label htmlFor={id}>{word}</label>
      <span className={styles.blank}>
        {children}
        <span id={`${id}-note`} className={noted ? styles.problem : styles.unseen}>{problem && SAY[problem]}</span>
      </span>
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
    element.style.removeProperty('--size');
    if (under && row) delete row.dataset.under;
    let sizes = measure();
    if (!sizes || !sizes[1] || sizes[0] <= sizes[1]) return;
    const full = parseFloat(getComputedStyle(element).fontSize);
    if (under && row && full * sizes[1] / sizes[0] < SMALLEST) {
      row.dataset.under = '';
      sizes = measure();
      if (!sizes || sizes[0] <= sizes[1]) return;
    }
    element.style.setProperty('--size', `${Math.max(SMALLEST, Math.floor(full * sizes[1] / sizes[0] * 2) / 2)}px`);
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
    // An answer too long for the space after "the hard part is" gets the whole width under it.
    delete row.dataset.under;
    if (last && tall() > parseFloat(getComputedStyle(box).minHeight) + 4) row.dataset.under = '';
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
          onBlur={event => onAnswer(field, event.target.value, true)}
        />
      )}
    </Row>
  );
}

/** The choice as a word in the sentence: a real select, so every phone and screen reader knows it. */
export function PickBlank({ field, value, problem, noted, onAnswer, word, label, open }: BlankProps & { value: string; open: boolean }) {
  const id = useId();
  const twin = useRef<HTMLSpanElement>(null);
  const shown = labelOf(value) || 'something';
  useOneLine(
    useCallback(() => {
      const element = twin.current;
      return element ? [element.offsetWidth, element.parentElement!.clientWidth] : null;
    }, []),
    useCallback(() => twin.current?.parentElement ?? null, []),
    `${open} ${shown}`,
  );
  return (
    <Row id={id} field={field} word={word} problem={problem} noted={noted}>
      <select
        id={id}
        name={field}
        className={styles.control}
        defaultValue=""
        required
        aria-label={`${word}: ${label}`}
        aria-invalid={Boolean(problem)}
        aria-describedby={`${id}-note`}
        onChange={event => { onAnswer(field, event.target.value, false); onAnswer(field, event.target.value, true); }}
      >
        {/* Shows in the row, but cannot be picked. */}
        <option value="" disabled hidden>something</option>
        {KINDS.map(({ kind, label: words }) => <option key={kind} value={kind}>{words}</option>)}
      </select>
      {/* The same words unseen, so the arrow and the line can follow them. */}
      <span ref={twin} className={styles.twin} aria-hidden="true"><i>{shown}</i><ChevronDown strokeWidth={2} /></span>
    </Row>
  );
}
