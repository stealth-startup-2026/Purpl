import { useSyncExternalStore } from 'react';
import { clean, isKind, type Kind } from '@/components/enquiry/b2/sentence';

/**
 * What the visitor has told the site so far, kept for this visit only, in this
 * browser only. The name must never go into an address, analytics or a request.
 */
export interface Yours {
  kind: Kind | null;
  name: string;
}

const KEY = 'purpl:yours';
const NOTHING: Yours = { kind: null, name: '' };
/** The longest name kept. */
export const NAME_LIMIT = 80;

/** What was last written, if the browser refused to store it. */
let kept: string | null = null;
let raw: string | null = null, parsed = NOTHING;
const listeners = new Set<() => void>();

function stored() {
  try {
    return kept ?? window.sessionStorage.getItem(KEY);
  } catch {
    // Storage can be switched off. Then it lasts until the page is left.
    return kept;
  }
}

function parse(text: string | null): Yours {
  try {
    const saved = JSON.parse(text ?? '{}');
    return {
      kind: typeof saved?.kind === 'string' && isKind(saved.kind) ? saved.kind : null,
      name: typeof saved?.name === 'string' ? clean(saved.name.slice(0, NAME_LIMIT)) : '',
    };
  } catch {
    // Something else is in there. Then nothing is known.
    return NOTHING;
  }
}

/** The same object until something changes. */
export function readYours(): Yours {
  const now = stored();
  if (now !== raw) {
    raw = now;
    parsed = parse(now);
  }
  return parsed;
}

export function writeYours(change: Partial<Yours>) {
  const next = JSON.stringify({ ...readYours(), ...change });
  try {
    window.sessionStorage.setItem(KEY, next);
    kept = null;
  } catch {
    // Private windows can refuse. The page still works, it just forgets sooner.
    kept = next;
  }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The same, kept up to date. Empty on the server and for the first moment in the browser. */
export const useYours = () => useSyncExternalStore(subscribe, readYours, () => NOTHING);
