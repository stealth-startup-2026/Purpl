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

/** Moves the page only as far as it takes to show a blank inside its own scroll margins. */
function show(box: Blank) {
  const view = window.visualViewport;
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(box);
  let top = (view?.offsetTop ?? 0) + parseFloat(scrollMarginTop);
  let bottom = (view?.offsetTop ?? 0) + (view?.height ?? window.innerHeight) - parseFloat(scrollMarginBottom);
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
    let height = view?.height ?? window.innerHeight, frame = 0;
    const check = () => {
      // Pinching to zoom also makes the view smaller, and must not move the page.
      if ((view && view.scale > 1.01) || !typing.current || typing.current !== document.activeElement) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (typing.current) show(typing.current); });
    };
    const resized = () => {
      const now = view?.height ?? window.innerHeight, shrunk = now < height;
      height = now;
      if (shrunk) check();
    };
    const moved = (event: KeyboardEvent) => { if (/^(Arrow|Home|End)/.test(event.key) && event.target instanceof HTMLTextAreaElement) check(); };
    const target = view ?? window;
    target.addEventListener('resize', resized);
    document.addEventListener('input', check);
    document.addEventListener('keyup', moved);
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener('resize', resized);
      document.removeEventListener('input', check);
      document.removeEventListener('keyup', moved);
    };
  }, []);

  return useCallback(({ target }: FocusEvent<HTMLFormElement>) => {
    const box: unknown = target;
    typing.current = typedIn(box) ? box : null;
    // Every blank, not only the growing ones: Safari shows the caret of a one-line blank and takes no notice of its scroll margins.
    if (typedIn(box)) requestAnimationFrame(() => show(box));
  }, []);
}
