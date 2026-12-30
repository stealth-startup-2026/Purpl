/**
 * The server's own check of an enquiry. The page checks too, but nothing it
 * says is trusted. The choices, limits and wording come from the page's
 * sentence.ts, which has no browser code, so the two cannot drift apart.
 */
import { EMPTY, LIMIT, clean, isEmail, problemWith, type Answers, type Field, type Problem } from '@/components/enquiry/b2/sentence';

export type FieldError = { field: Field; problem: Problem | 'too-long' | 'not-text' };
export type Checked = { ok: true; enquiry: Answers } | { ok: false; errors: FieldError[] };

/** Something a person can see: not only spaces, joiners and other invisible characters. */
const VISIBLE = /[^\p{C}\p{Z}]/u;

/** Forgiving like the page's, minus what could turn one address into two in a mail header. */
export const isAddress = (value: string) =>
  isEmail(value) && !/[<>()[\]\\,;:"]/.test(value) && !/@\.|\.\./.test(value);

function checkField(field: Field, raw: unknown): { value: string; problem?: FieldError['problem'] } {
  if (raw === undefined || raw === null) raw = '';
  if (typeof raw !== 'string') return { value: '', problem: 'not-text' };
  let value = clean(raw);
  if (!VISIBLE.test(value)) value = '';
  // Pasted addresses often carry an invisible character.
  if (field === 'email') value = value.replace(/\p{Cf}/gu, '');
  if (value.length > LIMIT[field]) return { value, problem: 'too-long' };
  const problem = problemWith(field, value) ?? (field === 'email' && !isAddress(value) ? 'email' : undefined);
  return { value, problem };
}

/** Takes anything at all. Unknown keys are dropped. */
export function checkEnquiry(raw: unknown): Checked {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const enquiry = { ...EMPTY };
  const errors: FieldError[] = [];
  for (const field of Object.keys(EMPTY) as Field[]) {
    const { value, problem } = checkField(field, given[field]);
    enquiry[field] = value;
    if (problem) errors.push({ field, problem });
  }
  return errors.length ? { ok: false, errors } : { ok: true, enquiry };
}
