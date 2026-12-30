'use client';

import { useEffect, useLayoutEffect, useRef, type MouseEvent } from 'react';
import { Copy, Pencil } from 'lucide-react';
import { ADDRESS, clean, closed, labelOf, message, type Answers, type Field } from './sentence';
import type { Phase } from './useEnquiry';
import styles from './Enquiry.module.css';

const SAY: Partial<Record<Phase, string>> = {
  opened: 'press send in your email',
  'opened-long': "check it's all there, then press send",
  'nothing-opened': 'nothing opened? copy it',
  copied: 'copied. send it to',
  'copy-by-hand': 'copy this. send it to',
  'not-sent': "didn't send",
};
/** Heard, not seen: the button already says it. */
const QUIET: Partial<Record<Phase, string>> = { sending: 'sending', sent: 'sent' };

/**
 * What to do next. A plain band when it only tells you something, a white
 * button when there is something to press, so the two never look alike. Always
 * on the page, unseen until the press, so a screen reader hears it change. It
 * says "sent" only when the server did, never for the visitor's own email.
 * `hush` empties it for a moment, so that copying twice is heard twice.
 */
export function NextStep({ phase, hush, onCopy }: { phase: Phase; hush: boolean; onCopy: () => void }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(phase);
  const words = SAY[phase], toAddress = phase === 'copied' || phase === 'copy-by-hand', press = phase === 'nothing-opened';
  // The small "copy" in the foot comes back once this one is pressed, and the focus with it. (The other way round is in useEnquiry.)
  useLayoutEffect(() => {
    const before = was.current, now = document.activeElement, small = box.current?.closest('form')?.querySelector<HTMLElement>('[data-copy]');
    was.current = phase;
    if (before === 'nothing-opened' && (phase === 'copied' || phase === 'opened') && now === document.body) small?.focus({ preventScroll: true });
  }, [phase]);
  return (
    <div ref={box} role="status" className={words ? styles.next : styles.unseen} data-press={press} data-address={toAddress}>
      {!hush && (press
        ? <button type="button" onClick={onCopy}>{words}<Copy strokeWidth={1.6} aria-hidden="true" /></button>
        : toAddress ? <span>{words} <a href={`mailto:${ADDRESS}`}>{ADDRESS}</a></span> : words ?? QUIET[phase])}
    </div>
  );
}

/** The smallest an address is set to stay on one line of the sentence. */
const SMALLEST = 16;
/**
 * The address and its full stop, kept on one line because this is where people
 * check it: smaller if it has to be, then broken before the "@", and inside a
 * word only when a piece is still too long.
 */
function Address({ email }: { email: string }) {
  const box = useRef<HTMLSpanElement>(null), at = email.lastIndexOf('@');
  useLayoutEffect(() => {
    const fit = () => {
      const element = box.current, line = element?.parentElement;
      if (!element || !line) return;
      element.style.fontSize = '';
      delete element.dataset.broken;
      const wide = element.getBoundingClientRect().width, room = line.clientWidth;
      if (wide <= room) return;
      const full = parseFloat(getComputedStyle(element).fontSize), fitting = (width: number) => Math.min(full, Math.floor(full * room / width * 2) / 2);
      let size = fitting(wide);
      // On two lines, only the longer half has to fit.
      if (size < SMALLEST) { element.dataset.broken = ''; size = fitting(wide * Math.max(at, email.length - at + 1) / email.length * 1.06); }
      // As a share of the full size, not in px: a browser set to enlarge text alone would enlarge a px size a second time.
      element.style.fontSize = `${Math.max(SMALLEST, size) / full}em`;
    };
    fit();
    document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [at, email]);
  return <span ref={box} className={styles.address}><b data-field="email">{email.slice(0, at)}<wbr />{email.slice(at)}</b>.</span>;
}

/** The blanks closed into one finished sentence, or the message itself when it has to be copied by hand. */
export function Finished({ answers, byHand, refused, onChange }: { answers: Answers; byHand: boolean; /** How many times the browser has refused to copy. */ refused: number; onChange: (field: Field) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  // As tall as the message, so none of it is out of sight. Browsers with `field-sizing` do this themselves.
  useLayoutEffect(() => {
    if (!byHand || CSS.supports('field-sizing', 'content')) return;
    const fit = () => { const element = box.current; if (!element) return; element.style.height = 'auto'; element.style.height = `${element.scrollHeight}px`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [answers, byHand]);
  // On every refusal, not only the first: the focus may be back on "copy".
  useEffect(() => {
    if (!byHand) return;
    const { scrollY } = window;
    box.current?.focus({ preventScroll: true });
    box.current?.select();
    // Chromium still scrolls to the end of the message a frame later, which can slide the line above it under the place.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => window.scrollTo({ top: scrollY })); });
    return () => cancelAnimationFrame(frame);
  }, [byHand, refused]);

  const said = (field: Field, words: string) => <b data-field={field}>{words}</b>;
  const [who, afterWho] = closed(answers.who), [name, afterName] = closed(answers.name), [slow, afterSlow] = closed(answers.slow);
  // A shortcut for a finger or a mouse. The pencil does the same for everyone.
  const tapped = (event: MouseEvent) => {
    const field = (event.target as HTMLElement).dataset.field as Field | undefined;
    if (field && !window.getSelection()?.toString()) onChange(field);
  };
  return (
    <div className={styles.finished}>
      {byHand
        ? <textarea ref={box} readOnly value={message(answers)} aria-label="your message, to copy" className={styles.words} />
        : (
          <p onClick={tapped}>
            i&apos;d like {said('what', labelOf(answers.what))} for {said('who', who)}{afterWho}
            {' '}i&apos;m {said('name', name)}{afterName}
            {' '}<span className={styles.together}>my email is</span> <Address email={clean(answers.email)} />
            {slow && <> the hard part is {said('slow', slow)}{afterSlow}</>}
          </p>
        )}
      <button type="button" aria-label="change your answers" className={styles.pencil} onClick={() => onChange('what')}><Pencil strokeWidth={1.6} aria-hidden="true" /></button>
    </div>
  );
}
