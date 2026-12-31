'use client';

import { useCallback, useEffect, useRef, type FocusEvent } from 'react';

type Blank = HTMLInputElement | HTMLTextAreaElement;

/** Part of a blank's scroll margins is only air. A tall answer may use this much of it, top and bottom, before anything meets a fade. */
const AIR = { top: 30, bottom: 38 };

/** Where the line with the caret is, for an answer taller than the space between the fades. */
function caretLine(box: Blank) {
  const style = getComputedStyle(box);
  const copy = document.createElement('div');
  for (const key of ['font', 'letter-spacing', 'line-height', 'padding', 'overflow-wrap', 'text-align']) copy.style.setProperty(key, style.getPropertyValue(key));
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', boxSizing: 'border-box', width: `${box.clientWidth}px`, whiteSpace: 'pre-wrap' });
  const caret = document.createElement('span');
  caret.textContent = '\u200b';
  const at = box.selectionEnd ?? box.value.length;
  copy.append(box.value.slice(0, at), caret, box.value.slice(at));
  document.body.append(copy);
  const rect = box.getBoundingClientRect(), top = rect.top + caret.offsetTop, bottom = top + parseFloat(style.lineHeight);
  copy.remove();
  // The first and last lines bring the blank's own edge with them.
  const edge = parseFloat(style.paddingTop) + 2;
  return { top: top - rect.top <= edge ? rect.top : top, bottom: rect.bottom - bottom <= edge ? rect.bottom : bottom };
}

/** A phone's keyboard is up: it covers the foot of the window without making the window shorter. */
export const keysUp = (view = window.visualViewport) => !!view && view.height * view.scale < document.documentElement.clientHeight - 120;

/** Whether getBoundingClientRect counts from the top of what can be seen, as an iPhone does, and not from the top of the window. Not known until the two differ. */
let fromSeen: boolean | undefined;
/**
 * Where the part of the window that can be seen starts, as getBoundingClientRect counts.
 * With a keyboard up, Chromium counts from the top of the window, which the keyboard does
 * not move. An iPhone counts from the top of what can be seen, and adding the offset there
 * sent the page hundreds of px the wrong way. The page's own scroll position says which it
 * is, at a moment when it agrees with one of the two. An iPhone's figures for what can be
 * seen lag behind a scroll, so they are not used once that is known.
 */
function seenFrom(view: VisualViewport | null) {
  if (!view) return 0;
  const page = view.pageTop - window.scrollY;
  if (fromSeen === undefined && view.offsetTop > 1 && (Math.abs(page) < 1 || Math.abs(page - view.offsetTop) < 1)) fromSeen = Math.abs(page) < 1;
  return fromSeen === undefined ? page : fromSeen ? 0 : view.offsetTop;
}

/** How long a phone takes to bring a blank above its keyboard by itself. Moving the page before it has done so adds the two moves together. */
const SETTLE = 160;

/** Moves the page only as far as it takes to show a blank inside its own scroll margins. */
function show(box: Blank) {
  const view = window.visualViewport;
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(box);
  const start = seenFrom(view);
  let top = start + parseFloat(scrollMarginTop);
  let bottom = start + (view?.height ?? window.innerHeight) - parseFloat(scrollMarginBottom);
  let { top: head, bottom: foot } = box.getBoundingClientRect();
  const extra = foot - head - (bottom - top);
  // A long answer first uses up the air, the foot's before the head's. The fades are deeper on wide screens and leave none.
  if (extra > 0 && window.innerWidth <= 640) {
    const below = Math.min(extra, AIR.bottom);
    bottom += below;
    top -= Math.min(extra - below, AIR.top);
  }
  // Longer still, and the line being typed is the part that has to be seen.
  if (foot - head > bottom - top + 1) ({ top: head, bottom: foot } = caretLine(box));
  const under = foot - bottom, over = head - top;
  const by = under > 0 ? under : Math.min(over, 0);
  if (by) window.scrollBy({ top: by, behavior: 'instant' });
}

const typedIn = (box: unknown): box is Blank => box instanceof HTMLTextAreaElement || (box instanceof HTMLInputElement && box.type !== 'radio');

/**
 * Keeps the blank being typed in clear of the white fades. Put what it returns
 * on the form's onFocus. Chromium follows the caret, not the box, when a growing
 * blank is focused; a phone's keyboard can shrink the window after the focus;
 * and a long answer grows down the page as it is typed.
 */
export function useClearFades() {
  const typing = useRef<Blank | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    let height = view?.height ?? window.innerHeight, frame = 0, timer = 0;
    const check = () => {
      // Pinching to zoom also makes the view smaller, and must not move the page.
      if ((view && view.scale > 1.01) || !typing.current || typing.current !== document.activeElement) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (typing.current) show(typing.current); });
    };
    const resized = () => {
      const now = view?.height ?? window.innerHeight, shrunk = now < height;
      height = now;
      if (!shrunk) return;
      window.clearTimeout(timer);
      if (keysUp(view)) timer = window.setTimeout(check, SETTLE);
      else check();
    };
    const moved = (event: KeyboardEvent) => { if (/^(Arrow|Home|End)/.test(event.key) && event.target instanceof HTMLTextAreaElement) check(); };
    const target = view ?? window;
    target.addEventListener('resize', resized);
    document.addEventListener('input', check);
    document.addEventListener('keyup', moved);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      target.removeEventListener('resize', resized);
      document.removeEventListener('input', check);
      document.removeEventListener('keyup', moved);
    };
  }, []);

  return useCallback(({ target }: FocusEvent<HTMLFormElement>) => {
    const box: unknown = target;
    typing.current = typedIn(box) ? box : null;
    // Every blank, not only the growing ones: Safari shows the caret of a one-line blank and takes no notice of its scroll margins.
    if (!typedIn(box)) return;
    if (keysUp()) window.setTimeout(() => { if (typing.current === box) show(box); }, SETTLE);
    else requestAnimationFrame(() => show(box));
  }, []);
}
