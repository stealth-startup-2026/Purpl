'use client';

import { useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { keysUp, useClearFades } from '@/components/enquiry/shared/useClearFades';
import { Finished, NextStep } from './AfterPress';
import { PickBlank, TextBlank } from './Blanks';
import type { PlaceAnswer } from './scene/place';
import { ADDRESS, isKind, problems, type Field } from './sentence';
import { useEnquiry } from './useEnquiry';
import { usePicture } from './usePicture';
import styles from './Enquiry.module.css';

const order: Field[] = ['what', 'who', 'name', 'email', 'slow'];
const labels = { what: "what we'd make", who: "who or what it's for", name: 'your name', email: 'your email', slow: "what's hard about it now, optional" };
const load = () => import('./scene/place').then(({ loadPlace }) => loadPlace());

/** One sentence to finish, and the small place it builds, in the style of the founders' heads. `canSend`: the site can send enquiries itself, as far as the server page knows. */
export function Enquiry({ canSend = false }: { canSend?: boolean }) {
  const enquiry = useEnquiry(order, labels, canSend);
  const { answers, settled, phase, ready, closed } = enquiry;
  const clearFades = useClearFades();
  const [at, setAt] = useState<Field | null>(null);
  const answer = useMemo<PlaceAnswer>(() => ({ typed: answers, settled, at, opened: closed }), [answers, settled, at, closed]);
  const { canvas, live, near, drag } = usePicture(load, answer);
  const place = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const complete = !problems(answers, order).length;
  /** The site is sending it, or has. */
  const going = phase === 'sending' || phase === 'sent';

  // The still is hidden while the 3D is up, so it only follows the choice, and only downloads, when it is needed.
  const choice = isKind(settled.what) ? settled.what : 'empty';
  const [shown, setShown] = useState<string>(choice);
  if (!live && shown !== choice) setShown(choice);
  const still = `/lab/enquiry/b2/${shown}`;

  // On a phone the place stays in view while the blanks scroll under it, and gets shorter as it does. The CSS does the rest.
  // Run again when the blanks close or open: in a short window that changes the height of the place with no scroll to say so.
  useLayoutEffect(() => {
    const box = place.current, sheet = box?.parentElement, drawing = canvas.current;
    if (!box || !sheet || !drawing) return;
    const view = window.visualViewport;
    let was = 1;
    const follow = () => {
      // A phone's keyboard covers the foot of the window without making it shorter, and the page is then moved about inside the window. What is pinned to the top of the window goes out of sight and comes back, so while the keyboard is up the CSS pins nothing, and the place keeps the height it had.
      const keys = keysUp(view);
      if (keys !== 'keys' in sheet.dataset) {
        if (keys) sheet.dataset.keys = ''; else delete sheet.dataset.keys;
        // The keyboard has gone but a line still has the focus, such as the one that opens the list. What is pinned again must not come back over it.
        const held = document.activeElement;
        if (!keys && held && sheet.contains(held) && held.closest('[data-row]')) held.scrollIntoView({ block: 'nearest' });
      }
      const up = keys ? was : Math.round(Math.min(400, Math.max(-144, -sheet.getBoundingClientRect().top)));
      if (up !== was) {
        sheet.style.setProperty('--up', `${up}px`);
        // The title is gone within the first few px. A plain number, because not every browser can divide one length by another in CSS.
        sheet.style.setProperty('--fade', String(Math.min(1, Math.max(0, (-120 - up) / 8))));
      }
      was = up;
      // The canvas is scaled to the box rather than resized, which would make the graphics start again on every scroll.
      box.style.setProperty('--fit', String(box.clientHeight / drawing.offsetHeight));
      // As it gets shorter the camera comes in, a little for every bit of scroll, so nothing jumps.
      const full = drawing.offsetHeight, least = parseFloat(getComputedStyle(sheet).getPropertyValue('--short')) || full, gone = full - box.clientHeight;
      const shorter = gone > 0 && full > least;
      near(shorter ? Math.round(box.clientWidth / box.clientHeight * 50) / 50 : 0, shorter ? Math.round(Math.min(1, gone / (full - least)) * 100) / 100 : 0);
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    view?.addEventListener('resize', follow);
    return () => { window.removeEventListener('scroll', follow); window.removeEventListener('resize', follow); view?.removeEventListener('resize', follow); };
  }, [canvas, near, closed]);

  // Where each answer stood just before the press, so its words can move from there into the finished sentence.
  const spots = useRef<Record<string, DOMRect>>({});
  const measure = () => {
    if (closed) return;
    spots.current = Object.fromEntries([...sheet.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []].map(row => [row.dataset.row, row.querySelector('[name]')!.getBoundingClientRect()]));
  };

  // After the press the foot of the sheet sits at the foot of the window, which is where the button was.
  useLayoutEffect(() => {
    const foot = sheet.current?.nextElementSibling;
    if (!closed || !foot) return;
    const down = foot.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
    // Copying by hand starts with what to do, at the top of the sheet, which must not slide under the place (76 + 176 px), or in a short window under the site's name.
    const most = phase === 'copy-by-hand' ? sheet.current!.getBoundingClientRect().top + window.scrollY - (window.innerHeight < 600 ? 150 : 252)
      // After a long answer in a short window, the sentence stops below the site's name too. The last of the buttons is then a short scroll away.
      : window.innerHeight < 600 ? sheet.current!.querySelector('p')!.getBoundingClientRect().top + window.scrollY - 100 : down;
    window.scrollTo({ top: Math.max(0, Math.min(down, most)) });
  }, [closed, phase]);
  // The rows close into the sentence. Only where the words are drawn moves: the layout is already final.
  useLayoutEffect(() => {
    if (!closed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // No word starts above the sheet: in a short window the place is no longer pinned over it, and the words would cross the picture.
    const ceiling = sheet.current?.getBoundingClientRect().top ?? 0;
    for (const word of sheet.current?.querySelectorAll<HTMLElement>('p b') ?? []) {
      const from = spots.current[word.dataset.field ?? ''], lines = word.getClientRects(), to = lines[0];
      // An answer broken over two lines only moves up or down: sideways, its second line would start off the page.
      if (from && to) word.animate([{ left: `${lines.length > 1 ? 0 : from.left - to.left}px`, top: `${Math.max(from.top + 8, ceiling) - to.top}px` }, { left: 0, top: 0 }], { duration: 350, easing: 'cubic-bezier(.3, 0, .1, 1)' });
    }
    spots.current = {};
  }, [closed]);

  const onFocus = (event: FocusEvent<HTMLFormElement>) => {
    clearFades(event);
    setAt(order.find(field => field === (event.target as unknown as HTMLInputElement).name) ?? null);
  };
  // An iPhone brings every blank it is sent to into the middle of what its keyboard leaves, so the page moved with each line tapped. With the keyboard up, a tap on another line goes there with the page left where it is: clearFades moves it, and only when that line cannot be seen.
  const finger = useRef(false);
  const onMouseDown = (event: MouseEvent<HTMLFormElement>) => {
    const to = (event.target as HTMLElement).closest('[data-row]')?.querySelector<HTMLElement>('input:not([type="hidden"]), textarea');
    if (!finger.current || !to || to === document.activeElement || !('keys' in event.currentTarget.dataset)) return;
    event.preventDefault();
    to.focus({ preventScroll: true });
  };

  return (
    <form {...enquiry.formProps} onSubmitCapture={measure} onFocus={onFocus} onBlur={() => setAt(null)} onPointerDownCapture={event => { finger.current = event.pointerType === 'touch'; }} onMouseDown={onMouseDown} className={styles.form} aria-label="enquiry">
      <h1 className={styles.title}>enquiry</h1>
      <div ref={place} className={styles.place} data-live={live} aria-hidden="true" {...drag}>
        <picture>
          <source media="(max-width: 860px)" srcSet={`${still}-phone.webp`} />
          {/* A plain image: it is only seen before, or without, the 3D one. */}
          <img src={`${still}-desktop.webp`} alt="" className={styles.still} />
        </picture>
        <canvas ref={canvas} className={styles.canvas} />
      </div>
      <div className={styles.cover} aria-hidden="true" />
      <div ref={sheet} className={styles.sentence} data-closed={closed}>
        {/* Hidden, not removed, once closed: the controls hold the answers. */}
        <div className={styles.rows} hidden={closed}>
          <PickBlank {...enquiry.field('what')} value={answers.what} open={!closed} word="i'd like" label={labels.what} />
          <TextBlank {...enquiry.field('who')} value={answers.who} open={!closed} word="for" label={labels.who} grow />
          <TextBlank {...enquiry.field('name')} value={answers.name} open={!closed} word="i'm" label={labels.name} />
          <TextBlank {...enquiry.field('email')} value={answers.email} open={!closed} word="my email is" label={labels.email} />
          <TextBlank {...enquiry.field('slow')} value={answers.slow} open={!closed} word="the hard part is" label={labels.slow} grow last />
        </div>
        {closed && <Finished answers={answers} byHand={phase === 'copy-by-hand'} refused={enquiry.refused} onChange={enquiry.reopen} />}
        <NextStep phase={phase} hush={enquiry.hush} onCopy={enquiry.copy} />
        {/* A trap for bots. A person never sees it. */}
        <input type="text" name="extra" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.unseen} />
        <div role="status" className={styles.unseen}>{phase === 'left' && enquiry.left}</div>
        <noscript><p className={styles.scriptless}>write to</p></noscript>
      </div>
      <div className={styles.foot} data-closed={closed}>
        {/* Disabled until the script runs: Enter would otherwise load this page with the answers in its address. Firefox would bring back "not disabled" on a reload, before the script, unless told not to remember it. */}
        <button type="submit" disabled={!ready} {...{ autoComplete: 'off' }} aria-label={going || enquiry.direct ? undefined : 'email it, opens your email app'} className={styles.main} data-complete={complete}>
          {going ? phase : enquiry.direct ? 'send it' : 'email it'}{!going && <ArrowUpRight size={24} strokeWidth={1.4} aria-hidden="true" />}
        </button>
        {closed && !going && <button type="button" data-copy hidden={phase === 'nothing-opened'} aria-label="copy the message" className={styles.copy} onClick={enquiry.copy}>copy</button>}
        {/* It moves up beside the words that point to it. */}
        {phase !== 'copied' && phase !== 'copy-by-hand' && <a href={`mailto:${ADDRESS}`}>{ADDRESS}</a>}
      </div>
    </form>
  );
}
