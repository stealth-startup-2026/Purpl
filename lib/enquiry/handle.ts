/**
 * What /api/enquiry does with a POST. Apart from the route so tests can give it
 * a pretend provider. The visitor's details are never logged or sent back.
 */
import { buildMessage } from './message';
import type { Picked } from './providers';
import type { Sent } from './providers/types';
import { checkEnquiry, type FieldError } from './schema';
import { MIN_MS, type Reason } from './wire';

/** The longest honest enquiry is under 3 KB. */
const MAX_BYTES = 10_000;
const PER_WINDOW = 5;
const WINDOW = 10 * 60_000;
/** So a flood of addresses cannot fill the memory. */
const MOST_KEPT = 5000;

/** Room for one more in a list that forgets its oldest. */
function makeRoom(kept: Map<string, unknown>) {
  if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
}

/**
 * Best effort only. Serverless runs several copies of this and restarts them
 * at will, and each copy counts for itself, so the real limit can be higher.
 */
function createLimiter() {
  const seen = new Map<string, { count: number; until: number }>();
  return (who: string, now: number) => {
    const was = seen.get(who);
    if (was && was.until > now) { was.count += 1; return was.count <= PER_WINDOW; }
    seen.delete(who);
    makeRoom(seen);
    seen.set(who, { count: 1, until: now + WINDOW });
    return true;
  };
}

/**
 * A ceiling on what one copy of this sends in a day, whoever asks, so a flood
 * cannot use up the email allowance we share with our other apps. Past it the
 * page offers the visitor's own email app. Best effort, like the limiter.
 */
const PER_DAY = 40;
const DAY = 24 * 60 * 60_000;
function createCeiling() {
  let count = 0, until = 0;
  return (now: number) => {
    if (until <= now) { count = 0; until = now + DAY; }
    return ++count <= PER_DAY;
  };
}

/** Browsers set Origin themselves, so a page elsewhere cannot fake it. Comparing hosts covers localhost, previews and the real site alike. */
function isOurs(headers: Headers) {
  const from = headers.get('origin') ?? headers.get('referer') ?? '';
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  return !!host && URL.canParse(from) && new URL(from).host === host.toLowerCase();
}

/** Vercel sets these itself and drops whatever the visitor sent. */
const addressOf = (headers: Headers) =>
  headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';

/** Stops reading at the cap, whatever Content-Length claims. Null when it is too big. */
async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let size = 0, text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
}

const answer = (body: object, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const no = (reason: Reason, status: number, more: { fields?: FieldError[] } = {}) => answer({ ok: false, reason, ...more }, status);

export function createHandler({ pick, now = Date.now }: { pick: () => Picked; now?: () => number }) {
  const allow = createLimiter();
  const underCeiling = createCeiling();
  /** Presses already sent or on their way, so a retry waits for the first instead of sending again. Best effort, like the limiter. */
  const presses = new Map<string, Promise<Sent>>();

  return async function handle(request: Request): Promise<Response> {
    if (!isOurs(request.headers)) return no('bad-origin', 403);
    if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return no('bad-request', 415);

    let body: Record<string, unknown>;
    try {
      const text = await readCapped(request);
      if (text === null) return no('too-large', 413);
      body = JSON.parse(text);
      if (typeof body !== 'object' || body === null) throw new Error();
    } catch { return no('bad-request', 400); }

    const { answers, trap, elapsed, id } = body;
    // Said out loud rather than a pretend "sent": if autofill ever trips these, the visitor still gets the email link.
    if (trap !== '') return no('refused', 400);
    if (typeof elapsed !== 'number' || elapsed < MIN_MS) return no('refused', 400);
    if (typeof id !== 'string' || !/^[\w-]{16,64}$/.test(id)) return no('bad-request', 400);
    if (!allow(addressOf(request.headers), now())) return no('too-many', 429);

    const checked = checkEnquiry(answers);
    if (!checked.ok) return no('invalid', 422, { fields: checked.errors });

    const { provider } = pick();
    if (!provider) return no('not-configured', 503);

    let press = presses.get(id);
    if (!press) {
      if (!underCeiling(now())) return no('too-many', 429);
      makeRoom(presses);
      press = provider.send({ enquiry: checked.enquiry, message: buildMessage(checked.enquiry), id });
      presses.set(id, press);
    }
    const sent = await press;
    if (sent.ok) return answer({ ok: true }, 200);
    presses.delete(id);
    console.error(`[enquiry] ${provider.name} ${sent.reason}`, sent.status ?? '');
    return no('not-sent', 502);
  };
}
