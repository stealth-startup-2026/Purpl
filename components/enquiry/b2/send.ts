/**
 * Sends an enquiry through the site instead of the visitor's email app.
 * Anything but 'sent' means: offer the email link.
 */
import { ENDPOINT, MIN_MS, type Payload } from '@/lib/enquiry/wire';
import type { Answers } from './sentence';

export type Outcome = 'sent' | 'not-configured' | 'failed';
export type Meta = {
  /** Date.now() when the visitor first touched the form. */
  startedAt: number;
  /** The hidden field's value. A person leaves it empty. */
  trap: string;
};

/** Longer than the server gives the provider, so a slow yes is not taken for a no. */
const TIMEOUT = 12_000;
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
/** Gives up after this long. Safari before 16 has no AbortSignal.timeout, and without this the whole page fell over there. */
const within = (ms: number) => {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
};

let asked: Promise<boolean> | undefined;
/** Asked once per page load. Not being able to ask counts as no, and is asked again next time. */
export function isConfigured(): Promise<boolean> {
  asked ??= fetch(ENDPOINT, { signal: within(5000) })
    .then(async response => {
      if (!response.ok) throw new Error('no answer');
      return (await response.json()).configured === true;
    })
    .catch(() => { asked = undefined; return false; });
  return asked;
}

export async function sendEnquiry(answers: Answers, { startedAt, trap }: Meta): Promise<Outcome> {
  if (!await isConfigured()) return 'not-configured';
  // Autofill can finish the form faster than the server believes a person can.
  const early = MIN_MS - (Date.now() - startedAt);
  if (early > 0) await wait(Math.min(early, MIN_MS));

  const payload: Payload = { answers, trap, elapsed: Math.max(MIN_MS, Date.now() - startedAt), id: newId() };
  const signal = within(TIMEOUT);
  const post = () => fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal });
  try {
    // Only a lost connection is tried again. The id stays the same, so it is still one email.
    const response = await post().catch(async error => {
      if (signal.aborted) throw error;
      await wait(600);
      return post();
    });
    const result = await response.json();
    if (response.ok && result.ok === true) return 'sent';
    return result.reason === 'not-configured' ? 'not-configured' : 'failed';
  } catch { return 'failed'; }
}

/** crypto.randomUUID is missing on plain http, which is how a phone opens the dev server. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
