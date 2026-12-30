import { isKind, type Kind } from '@/components/enquiry/b2/sentence';

/**
 * What the visitor has told the site so far, kept for this visit only, in this
 * browser only. The name must never go into an address, analytics or a request.
 */
export interface Yours {
  kind: Kind | null;
  name: string;
}

const KEY = 'purpl:yours';

export function readYours(): Yours {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? '{}');
    return {
      kind: typeof saved?.kind === 'string' && isKind(saved.kind) ? saved.kind : null,
      name: typeof saved?.name === 'string' ? saved.name : '',
    };
  } catch {
    // Storage can be switched off, or hold something else. Then nothing is known.
    return { kind: null, name: '' };
  }
}

export function writeYours(change: Partial<Yours>) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...readYours(), ...change }));
  } catch {
    // Private windows can refuse. The page still works, it just forgets.
  }
}
