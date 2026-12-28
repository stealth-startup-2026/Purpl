import type { CSSProperties } from 'react';
import type { Metadata, Viewport } from 'next';
import QRCode from 'qrcode';
import { COMPANY, vCard, type Card } from './cards';
import styles from './BusinessCard.module.css';

const QUIET_ZONE = 4;
const NAME_SIZE = 108;
/** Room between the card's left edge and the portrait, over the width of one letter. */
const NAME_ROOM = 650 / 0.554;

export const cardViewport: Viewport = { themeColor: '#f1efeb' };

export function cardMetadata({ first, last }: Card): Metadata {
  const title = `${first} ${last} · purpl`.toLowerCase();
  // These carry personal phone numbers, so search engines are kept out.
  return { title, robots: { index: false, follow: false }, openGraph: { title }, twitter: { title } };
}

function ContactCode({ card }: { card: Card }) {
  const { modules } = QRCode.create(vCard(card), { errorCorrectionLevel: 'L' });
  const size = modules.size + QUIET_ZONE * 2;
  let path = '';
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) path += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
    }
  }
  return (
    <svg className={styles.code} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`QR code that saves ${card.first} ${card.last} as a contact`}>
      <path d={path} />
    </svg>
  );
}

/** A business card to hold up on a phone. Everything scales from a 1240 by 1744 layout. */
export function BusinessCard({ card }: { card: Card }) {
  const { head, first, last, role, email, phone } = card;
  const nameSize = Math.min(NAME_SIZE, NAME_ROOM / Math.max(first.length, last.length));
  return (
    <main className={styles.page}>
      <div className={styles.stage}>
        <div className={styles.panel}>
          <h1 className={styles.name} style={{ '--name': nameSize } as CSSProperties}>{first} <br />{last}</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.portrait} src={`/team/${head}.webp`} alt={`Low poly portrait of ${first} ${last}`} width={648} height={648} />
          <p className={`${styles.details} ${styles.left}`}>
            {role && <span>{role}</span>}
            <span>{COMPANY}</span>
          </p>
          <p className={`${styles.details} ${styles.right}`}>
            {email && <a href={`mailto:${email}`}>{email}</a>}
            {phone && <a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a>}
          </p>
        </div>
        <ContactCode card={card} />
      </div>
    </main>
  );
}
