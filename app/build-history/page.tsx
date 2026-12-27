import type { Metadata } from "next";
import Link from "next/link";
import { BottomFade, PortfolioHeader } from "@/components/brand/PortfolioChrome";
import { ProofSheet } from "@/components/build-history/ProofSheet";
import { welcomeBlossom as data } from "@/components/build-history/data";
import { MONTHS } from "@/components/build-history/timeline";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "build history · purpl",
  description: `${data.client}, built by purpl: ${data.totals.commits} commits over ${data.totals.days} days, from an empty shell to ${data.liveHost}.`,
};

/** "02 Jul" from an ISO date that already carries Sydney time. */
const fmt = (iso: string) => `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

export default function BuildHistoryPage() {
  return (
    <div className={styles.page} data-purpl-page>
      <PortfolioHeader />
      <main className="relative z-[2] flex flex-1 flex-col">
        <header className={styles.hero}>
          <p className={styles.eyebrow}>build history</p>
          <h1 className={styles.title}>{data.client.toLowerCase()}</h1>
          <p className={styles.dates}>
            {fmt(data.totals.first)} to {fmt(data.totals.last)} {data.totals.last.slice(0, 4)}
          </p>
          <span aria-hidden="true" className={styles.cue}>
            scroll
            <svg width="28" height="32" viewBox="0 0 18 22" fill="none">
              <path d="M9 4v13m-5-5 5 5 5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </header>

        <ProofSheet data={data} />

        {/* "visit" lives in the section's facts row; only the way on sits below */}
        <nav aria-label="More" className={styles.outro}>
          <Link href="/#folder-projects" className={styles.more}>
            more work
          </Link>
        </nav>
      </main>
      <BottomFade />
    </div>
  );
}
