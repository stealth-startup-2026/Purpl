/** What the page and /api/enquiry agree on. Safe in the browser: no secrets, no server code. */
import type { Answers } from '@/components/enquiry/b2/sentence';

export const ENDPOINT = '/api/enquiry';

/** Nobody finishes the sentence faster than this. The page waits out the rest, a script posting straight to us does not. */
export const MIN_MS = 3000;

export type Payload = {
  answers: Answers;
  /** The hidden field no person sees. Has to be empty. */
  trap: string;
  /** Milliseconds since the visitor first touched the form. */
  elapsed: number;
  /** New for each press and the same on its retry, so one press is one email. */
  id: string;
};

export type Reason =
  | 'bad-origin' | 'too-large' | 'bad-request' | 'refused' | 'too-many'
  | 'invalid' | 'not-configured' | 'not-sent';
