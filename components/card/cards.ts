export type Card = {
  head: 'jaden' | 'kevin' | 'violet';
  first: string;
  last: string;
  role?: string;
  email?: string;
  phone?: string;
};

export const COMPANY = 'purpl solutions';
/** Where every card's QR code goes. */
export const QR_LINK = 'https://purpl.solutions/work';

export const cards: Record<Card['head'], Card> = {
  jaden: { head: 'jaden', first: 'Jaden', last: 'Khuu', role: 'co-founder', email: 'contact@purpl.au', phone: '+61 415 477 345' },
  kevin: { head: 'kevin', first: 'Kevin', last: 'Hu', role: 'co-founder', email: 'contact@purpl.au' },
  violet: { head: 'violet', first: 'Violet', last: 'Nwe', role: 'co-founder', email: 'contact@purpl.au' },
};
