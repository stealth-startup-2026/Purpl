'use client';

import { Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { KINDS, labelOf, type Kind } from '@/components/enquiry/b2/sentence';
import styles from './WordMenu.module.css';

/** False on the server and until the scripts wake. Until then the plain menu under this one does the work. */
export function useLive() {
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(true); }, []);
  return live;
}

/**
 * The site's own list of what purpl makes, in place of the phone's or the
 * computer's. It lies over a plain menu, which goes on showing the word, and
 * opens below the line, or above it where there is more room.
 */
export function WordMenu({ id, value, said, className, onPick, onOpen, onFocus, onBlur, ref }: {
  id: string;
  value: Kind | '';
  /** The words before the blank, for those who hear the page. */
  said: string;
  className?: string;
  onPick: (kind: Kind) => void;
  /** As the list comes out. */
  onOpen?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
}) {
  const button = useRef<HTMLButtonElement | null>(null), list = useRef<HTMLUListElement>(null);
  /** The list is out, and which choice the arrow keys are on. */
  const [down, setDown] = useState(false), [on, setOn] = useState(-1);
  /** What has been typed towards a choice, and whether the mark was put where it is by the keys. */
  const typed = useRef({ letters: '', at: 0 }), byKeys = useRef(false);

  const drop = () => {
    typed.current.letters = '';
    byKeys.current = false;
    setOn(KINDS.findIndex(({ kind }) => kind === value));
    onOpen?.();
    setDown(true);
  };
  const pick = (kind: Kind) => { setDown(false); onPick(kind); };

  // Below the line where it fits, above where that side has more room, and never past the window or the sheet it is on.
  useLayoutEffect(() => {
    if (!down) return;
    const box = list.current, line = button.current;
    if (!box || !line) return;
    const place = () => {
      const at = line.getBoundingClientRect(), bounds = line.closest('[data-menu-bounds]')?.getBoundingClientRect();
      const below = Math.min(window.innerHeight, bounds?.bottom ?? Infinity) - at.bottom - 12;
      const above = at.top - Math.max(0, bounds?.top ?? 0) - 12;
      box.style.maxHeight = '';
      const up = box.offsetHeight > below && above > below;
      box.dataset.up = String(up);
      box.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
      // And never off the side of a narrow or sideways screen.
      box.style.marginLeft = '';
      const now = box.getBoundingClientRect(), over = now.right - (window.innerWidth - 12);
      if (over > 0) box.style.marginLeft = `${-Math.min(over, now.left - 12)}px`;
      else if (now.left < 12) box.style.marginLeft = `${12 - now.left}px`;
      const chosen = box.querySelector<HTMLElement>('[aria-selected="true"]');
      if (chosen) box.scrollTop = chosen.offsetTop + chosen.offsetHeight - box.clientHeight;
    };
    place();
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!line.contains(target) && !box.contains(target)) setDown(false);
    };
    const shut = () => setDown(false);
    document.addEventListener('pointerdown', away);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', shut, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', shut);
    };
  }, [down]);

  // The choice the keys are on is kept in sight.
  useEffect(() => {
    if (down && byKeys.current && on >= 0) list.current?.children[on]?.scrollIntoView({ block: 'nearest' });
  }, [down, on]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event, last = KINDS.length - 1;
    const letter = key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;
    if (!down) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') { event.preventDefault(); return drop(); }
      // Typing opens it too, and goes on below to the choice being spelt.
      if (!letter) return;
      drop();
    }
    // The list goes, and whatever window it is on stays.
    if (key === 'Escape') { event.nativeEvent.stopImmediatePropagation(); return setDown(false); }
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
    const found = KINDS.findIndex(({ label }) => [label, label.replace(/^an? /, '')].some(text => text.toLowerCase().startsWith(letters)));
    if (found >= 0) { byKeys.current = true; setOn(found); }
  };

  const shown = labelOf(value) || 'something';
  return (
    <>
      <button
        ref={element => {
          button.current = element;
          if (typeof ref === 'function') ref(element);
          else if (ref) ref.current = element;
        }}
        type="button"
        id={id}
        // Said outright, because Safari leaves a plain button out of the Tab order.
        tabIndex={0}
        className={`${styles.open} ${className ?? ''}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={down}
        aria-controls={`${id}-list`}
        aria-activedescendant={down && on >= 0 ? `${id}-${KINDS[on].kind}` : undefined}
        aria-label={`${said}: ${shown}`}
        data-word-menu
        onClick={() => {
          // Safari does not give a pressed button the focus, and the keys follow the focus.
          button.current?.focus({ preventScroll: true });
          if (down) setDown(false); else drop();
        }}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={() => { setDown(false); onBlur?.(); }}
      />
      {down && (
        // Pressing a choice must not take the focus off the line.
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={said} className={styles.menu} onMouseDown={event => event.preventDefault()}>
          {KINDS.map(({ kind, label }, index) => (
            <li
              key={kind}
              id={`${id}-${kind}`}
              role="option"
              aria-selected={kind === value}
              data-kind={kind}
              data-on={index === on || undefined}
              onPointerMove={() => { byKeys.current = false; setOn(index); }}
              onClick={() => pick(kind)}
            >
              {label}{kind === value && <Check strokeWidth={2} aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
