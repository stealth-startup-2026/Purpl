'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { copyText } from '@/components/enquiry/shared/copyText';
import { isConfigured, sendEnquiry } from './send';
import { EMPTY, LIMIT, LONG_LINK, emailLink, isKind, leftToDo, message, problemWith, problems, type Answers, type Field, type Problem } from './sentence';

export type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
export type Phase = 'idle' | 'left' | 'sending' | 'sent' | 'not-sent' | 'opened' | 'opened-long' | 'nothing-opened' | 'copied' | 'copy-by-hand';
/** Fired on window with the finished link just before it opens. Tests call preventDefault() so no email app ever starts. */
export const OPEN_EVENT = 'purpl:enquiry-open';

/** How long after the last key a half typed answer counts as an answer, for the pictures. */
const SETTLE = 900;
/** A page still in front this long after the press probably opened nothing. */
const WAIT = 2500;
/** Where this tab keeps the answers, so that leaving the page and coming back does not empty the blanks. */
const KEPT = 'purpl:enquiry';
/** A second press this soon after the email app was asked for is the same press. */
const TWICE = 600;

export type FieldProps = {
  field: Field;
  problem?: Problem;
  /** Printed for one blank at a time: the first that still needs something. */
  noted: boolean;
  onAnswer: (field: Field, value: string, done: boolean) => void;
  onNext: (event: KeyboardEvent<Control>) => void;
};

/**
 * One enquiry: its answers, what is missing, and the way out: sent by the site
 * when it can, by the visitor's own email when it cannot.
 * The controls are uncontrolled, so anything typed or autofilled before the
 * script arrives is kept and read on mount.
 */
export function useEnquiry(order: Field[], labels: Partial<Record<Field, string>>, canSend: boolean) {
  const form = useRef<HTMLFormElement>(null);
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [settled, setSettled] = useState<Answers>(EMPTY);
  const [wrong, setWrong] = useState<Partial<Record<Field, Problem>>>({});
  const [phase, setPhase] = useState<Phase>('idle');
  const [left, setLeft] = useState('');
  const [ready, setReady] = useState(false);
  const [hush, setHush] = useState(false);
  const [refused, setRefused] = useState(0);
  const startedAt = useRef(0), busy = useRef(false), openedAt = useRef(0);
  /** Starts as what the page was built with. That can be out of date, so the server is asked again here and its answer wins. */
  const [configured, setConfigured] = useState(canSend);
  /** It went, or has to go, by the visitor's own email. It stays that way, so nothing is sent twice. */
  const [byEmail, setByEmail] = useState(false);
  const direct = configured && !byEmail;
  useEffect(() => { void isConfigured().then(setConfigured); }, []);
  const stopWaiting = useRef(() => {});
  useEffect(() => () => stopWaiting.current(), []);

  /** The form itself is the truth: autofill does not always tell React. */
  const read = useCallback((): Answers => {
    const next = { ...EMPTY };
    if (form.current) for (const [key, value] of new FormData(form.current)) {
      if (key in next && typeof value === 'string') next[key as Field] = value;
    }
    return next;
  }, []);

  const controls = useCallback((field: Field) =>
    form.current?.querySelector<Control>(`[name="${field}"]:checked`) ?? form.current?.querySelector<Control>(`[name="${field}"]`), []);

  useEffect(() => {
    const now = read();
    // What the browser did not bring back itself comes from what this tab last held. A browser never brings back the choice.
    try {
      const kept: Partial<Record<Field, unknown>> = JSON.parse(window.sessionStorage.getItem(KEPT) ?? '{}') ?? {};
      for (const field of order) {
        const value = kept[field];
        if (now[field] || typeof value !== 'string' || !value || value.length > LIMIT[field] || (field === 'what' && !isKind(value))) continue;
        now[field] = value;
        // The choice is drawn from the answers. The typed blanks hold their own.
        const control = controls(field);
        if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) control.value = value;
      }
    } catch { /* nothing kept, or nowhere to keep it */ }
    setAnswers(now);
    setSettled(now);
    setReady(true);
  }, [controls, order, read]);

  // Kept until it has gone, and never past the tab. Gone is sent by the site, or handed to the visitor's email app:
  // coming back to open, filled blanks after "press send in your email" looks as if nothing went. If nothing opened, the phase moves on and they are kept again.
  useEffect(() => {
    if (!ready) return;
    try {
      if (phase === 'sent' || phase === 'opened' || phase === 'opened-long') window.sessionStorage.removeItem(KEPT);
      else window.sessionStorage.setItem(KEPT, JSON.stringify(answers));
    } catch { /* a private window can refuse */ }
  }, [answers, phase, ready]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(answers), SETTLE);
    return () => window.clearTimeout(timer);
  }, [answers]);

  const onAnswer = useCallback((field: Field, value: string, done: boolean) => {
    startedAt.current ||= Date.now();
    // Leaving a blank reports the same value again, which must not undo "opened" or "copied".
    setAnswers(was => (was[field] === value ? was : { ...was, [field]: value }));
    if (done) setSettled(was => (was[field] === value ? was : { ...was, [field]: value }));
    else {
      setPhase('idle');
      // A gap is fixed by the first letter, an address only once it is whole.
      setWrong(was => {
        if (!was[field]) return was;
        const problem = problemWith(field, value);
        return { ...was, [field]: was[field] === 'missing' && problem !== 'missing' ? undefined : problem };
      });
    }
  }, []);

  /** Goes to a blank. An iPhone does not bring a button into view when it takes the focus, as it does a blank to type in. */
  const goTo = useCallback((field: Field) => {
    const control: HTMLElement | null | undefined = controls(field);
    control?.focus();
    if (control instanceof HTMLButtonElement) control.scrollIntoView({ block: 'nearest' });
  }, [controls]);

  /** Enter moves on, and only the last blank sends. Not while a word is still being composed. */
  const onNext = useCallback((event: KeyboardEvent<Control>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    // A new line in the blanks that have more than one.
    if (event.shiftKey && event.currentTarget instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    const next = order[order.indexOf(event.currentTarget.name as Field) + 1];
    // With a phone's keyboard up the page stays where it is: the form's onFocus moves it if the next blank cannot be seen.
    if (next) controls(next)?.focus({ preventScroll: !!form.current && 'keys' in form.current.dataset });
    else form.current?.requestSubmit();
  }, [controls, order]);

  /** Returns the answers when they are all there. Otherwise marks the gaps and goes to the first. */
  const check = useCallback(() => {
    const now = read();
    const missing = problems(now, order);
    // Drawn before the focus moves, so a screen reader lands on a blank that already says what is wrong.
    flushSync(() => {
      setAnswers(now);
      setSettled(now);
      setWrong(Object.fromEntries(missing.map(({ field, problem }) => [field, problem])));
      if (!missing.length) return;
      setLeft(leftToDo(missing, labels));
      setPhase('left');
    });
    if (!missing.length) return now;
    goTo(missing[0].field);
    return null;
  }, [goTo, labels, order, read]);

  const openEmail = useCallback((now: Answers) => {
    setByEmail(true);
    const href = emailLink(now);
    flushSync(() => setPhase(href.length > LONG_LINK ? 'opened-long' : 'opened'));
    // The blanks have just closed, and one of them may have held the focus.
    form.current?.querySelector<HTMLButtonElement>('[type="submit"]')?.focus({ preventScroll: true });
    stopWaiting.current();
    const timer = window.setTimeout(() => {
      if (!document.hasFocus() || document.hidden) return;
      // The small "copy" gives way to a bigger one. The browser drops the focus the moment it is hidden, so ask first.
      const copying = document.activeElement?.matches('[data-copy]');
      flushSync(() => setPhase(was => (was === 'opened' ? 'nothing-opened' : was)));
      if (copying) form.current?.querySelector<HTMLElement>('[data-press] button')?.focus({ preventScroll: true });
    }, WAIT);
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener('blur', left);
      document.removeEventListener('visibilitychange', left);
    };
    // Something opened. A slow mail app can take longer than the wait, so this goes on listening after it.
    const left = () => { stop(); setPhase(was => (was === 'nothing-opened' ? 'opened' : was)); };
    window.addEventListener('blur', left);
    document.addEventListener('visibilitychange', left);
    stopWaiting.current = stop;
    if (window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { href }, cancelable: true }))) window.location.href = href;
  }, []);

  const onSubmit = useCallback(async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current || phase === 'sent') return;
    const now = check();
    if (!now) return;
    // Straight from the press: after waiting for the server, browsers may block it.
    if (!direct) {
      // One press, one draft: a second press straight after, on the sentence that press closed, must not ask for the email app again.
      if ((phase === 'opened' || phase === 'opened-long') && Date.now() - openedAt.current < TWICE) return;
      openedAt.current = Date.now();
      return openEmail(now);
    }
    const trap = form.current?.querySelector<HTMLInputElement>('[name="extra"]')?.value ?? '';
    busy.current = true;
    flushSync(() => setPhase('sending'));
    // The blanks have just closed, and one of them may have held the focus.
    form.current?.querySelector<HTMLButtonElement>('[type="submit"]')?.focus({ preventScroll: true });
    const sent = await sendEnquiry(now, { startedAt: startedAt.current || Date.now(), trap }) === 'sent';
    busy.current = false;
    if (!sent) setByEmail(true);
    setPhase(sent ? 'sent' : 'not-sent');
  }, [check, direct, openEmail, phase]);

  /** Opens the blanks again, with every answer kept, and goes to one of them. */
  const reopen = useCallback((to: Field) => {
    // The answers on their way are the ones on the page.
    if (busy.current) return;
    flushSync(() => setPhase('idle'));
    goTo(to);
  }, [goTo]);

  const copy = useCallback(async () => {
    const now = check();
    if (!now) return;
    const next = await copyText(message(now)) ? 'copied' : 'copy-by-hand';
    // The same words again would not be read out, so they go away for a moment first.
    if (next === phase) { flushSync(() => setHush(true)); await new Promise(done => window.setTimeout(done, 120)); setHush(false); }
    if (next === 'copy-by-hand') setRefused(was => was + 1);
    setPhase(was => (was === 'idle' || was === 'left' ? was : next));
  }, [check, phase]);

  // Once it is fixed, the note moves on to the next blank that needs something.
  const first = order.find(name => wrong[name]);
  const field = (name: Field): FieldProps => ({ field: name, problem: wrong[name], noted: first === name, onAnswer, onNext });

  return {
    /** Spread on the <form>. */
    formProps: { ref: form, onSubmit, noValidate: true, autoComplete: 'on' },
    /** Spread on each blank. */
    field,
    /** As typed, on every key. */
    answers,
    /** The same, once a blank is left or typing pauses. Use this one for pictures. */
    settled,
    copy,
    hush,
    /** How many times copying has been refused. */
    refused,
    reopen,
    phase,
    /** The next press sends from the site. Otherwise it opens the email app. */
    direct,
    /** The press closed the blanks into one finished sentence. */
    closed: phase !== 'idle' && phase !== 'left',
    left,
    /** False until the script runs. Keep the buttons' space but hide them. */
    ready,
  };
}
