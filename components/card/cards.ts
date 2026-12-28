export type Card = {
  head: 'jaden' | 'kevin' | 'violet';
  first: string;
  last: string;
  role?: string;
  email?: string;
  phone?: string;
};

export const COMPANY = 'purpl solutions';
export const WEBSITE = 'https://purpl.au';

/** Names keep their capitals here for the saved contact; the card lowercases them. */
export const cards: Record<Card['head'], Card> = {
  jaden: { head: 'jaden', first: 'Jaden', last: 'Khuu', role: 'co-founder', email: 'contact@purpl.au', phone: '+61 415 477 345' },
  kevin: { head: 'kevin', first: 'Kevin', last: 'Hu', role: 'co-founder', email: 'contact@purpl.au' },
  violet: { head: 'violet', first: 'Violet', last: 'Nwe', role: 'co-founder', email: 'contact@purpl.au' },
};

const escape = (value: string) => value.replace(/[\\;,]/g, '\\$&');

/** The whole contact as vCard 3.0, so a scan saves it without opening a website. */
export function vCard({ first, last, role, email, phone }: Card) {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escape(last)};${escape(first)};;;`,
    `FN:${escape(`${first} ${last}`)}`,
    `ORG:${escape(COMPANY)}`,
    role && `TITLE:${escape(role)}`,
    email && `EMAIL:${email}`,
    phone && `TEL;TYPE=CELL:${phone.replace(/\s/g, '')}`,
    `URL:${WEBSITE}`,
    'END:VCARD',
  ].filter(Boolean).join('\r\n');
}
