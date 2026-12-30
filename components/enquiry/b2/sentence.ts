/**
 * The words behind the enquiry: what can be asked for, what counts as
 * a finished answer, and the email it turns into. No browser code and no
 * imports, so `node --test` can run it as it is.
 */
export const ADDRESS = 'contact@purpl.au';

export type Kind = 'website' | 'store' | 'app' | 'planner' | 'renders' | 'other';
export type Field = 'name' | 'what' | 'who' | 'slow' | 'email';
export type Answers = Record<Field, string>;
/** Nothing there; no @ in it; or an address that stops short. */
export type Problem = 'missing' | 'not-email' | 'email';

/** Only things the site already says purpl makes. Sources: docs/enquiry/STUDY.md, section 4. */
export const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'website', label: 'a website' },
  { kind: 'store', label: 'an online store' },
  { kind: 'app', label: 'a web or mobile app' },
  { kind: 'planner', label: 'a 3D product planner' },
  { kind: 'renders', label: '3D renders of a product' },
  { kind: 'other', label: 'something else' },
];

export const EMPTY: Answers = { name: '', what: '', who: '', slow: '', email: '' };
export const LIMIT: Record<Field, number> = { name: 80, what: 20, who: 160, slow: 300, email: 254 };
const REQUIRED: Field[] = ['name', 'what', 'who', 'email'];

/** Some mail apps cut or refuse links longer than about this. */
export const LONG_LINK = 1900;

export const isKind = (value: string): value is Kind => KINDS.some(({ kind }) => kind === value);
export const labelOf = (value: string) => KINDS.find(({ kind }) => kind === value)?.label ?? '';

/** One tidy line: no line breaks, control or direction-flipping characters, or halves of a cut emoji. */
export const clean = (value: string) =>
  value.replace(/[\u202a-\u202e\u2066-\u2069]|\p{Surrogate}/gu, '').replace(/[\s\p{Cc}]+/gu, ' ').trim();

/** For an answer that runs into our own punctuation. */
const open = (value: string) => clean(value).replace(/[\s.,;]+$/, '');
/** Ends a sentence, unless the visitor already did with ! or ? */
const stop = (value: string) => (/[!?…]$/.test(value) ? value : `${value}.`);

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(clean(value));
/** The same, minus what could turn one address into two in a mail header. It is what the server takes, so the page asks for no less. */
export const isAddress = (value: string) => isEmail(value) && !/[<>()[\]\\,;:"]/.test(value) && !/@\.|\.\./.test(value);

export function problemWith(field: Field, answer: string): Problem | undefined {
  const value = clean(answer);
  if (!REQUIRED.includes(field)) return undefined;
  if (field === 'what' ? !isKind(value) : !value) return 'missing';
  if (field !== 'email' || isAddress(value)) return undefined;
  return value.includes('@') ? 'email' : 'not-email';
}

/** What is left to do, in the order the page asks for it. */
export function problems(answers: Answers, order: Field[]): { field: Field; problem: Problem }[] {
  return order.flatMap(field => {
    const problem = problemWith(field, answers[field]);
    return problem ? [{ field, problem }] : [];
  });
}

const COUNT = ['no', 'one', 'two', 'three', 'four'];
/** "two blanks to go: your name, your email." */
export function leftToDo(left: { field: Field; problem: Problem }[], labels: Partial<Record<Field, string>>) {
  if (left.length === 1 && left[0].problem !== 'missing') return 'that email address looks unfinished.';
  const names = left.map(({ field }) => labels[field] ?? field).join(', ');
  return `${COUNT[left.length] ?? left.length} ${left.length === 1 ? 'blank' : 'blanks'} to go: ${names}.`;
}

/** An answer as it runs inside the finished sentence, and what closes it: nothing if the visitor already did with ! or ? */
export function closed(value: string): [string, string] {
  const words = open(value);
  return [words, stop(words).slice(words.length)];
}

/** The message, with \n line breaks. */
export function message(answers: Answers): string {
  const slow = open(answers.slow);
  return [
    'hi purpl,', '',
    `i'd like ${labelOf(answers.what)} for ${stop(open(answers.who))}`,
    // No full stop after an address: mail apps can swallow it into the link.
    `i'm ${stop(open(answers.name))} my email is ${clean(answers.email)}`,
    ...(slow ? ['', `the hard part is ${stop(slow)}`] : []),
  ].join('\n');
}

export const subject = (answers: Answers) => `enquiry from ${clean(answers.name)}`;

/** Opens the visitor's own email app. Nothing is sent by the page. */
export const emailLink = (answers: Answers) =>
  `mailto:${ADDRESS}?subject=${encodeURIComponent(subject(answers))}` +
  `&body=${encodeURIComponent(message(answers).replace(/\n/g, '\r\n'))}`;
