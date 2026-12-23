import { Lock } from "lucide-react";
import type { BuildHistory } from "./types";
import { Rulers } from "./Rulers";
import { hashAngle } from "./timeline";
import styles from "./ProofSheet.module.css";

/** Grease-pencil loop round the picked print: hand-drawn, not closed. */
export const LOOP_D =
  "M150,14 C188,22 197,58 190,92 C183,124 132,136 92,134 C46,132 9,114 6,76 C4,40 34,12 82,8 C120,5 152,9 174,27";

/** The smaller loop round the live frame's corner, with "live" inside. */
export const MARK_D =
  "M118,8 C146,10 157,28 152,44 C146,62 112,66 78,64 C42,63 8,56 6,36 C5,16 36,6 74,5 C98,4 120,6 138,15";

/**
 * The still proof sheet: server-rendered default, the no-JS view and the
 * prefers-reduced-motion view. Every print developed, nothing moves. The
 * last print is ringed in pencil, then shown large, as in the motion view.
 */
export function ContactSheet({ data }: { data: BuildHistory }) {
  const live = data.plates[data.plates.length - 1];
  return (
    <div className={styles.sheet}>
      <div className={styles.sheetHead} aria-hidden="true">
        <p className={styles.kicker}>proof sheet</p>
        <span className={styles.client}>{data.client.toLowerCase()}</span>
      </div>
      <ol className={styles.grid} aria-label="Prints">
        {data.plates.map((p, i) => {
          const isLive = i === data.plates.length - 1;
          return (
            <li key={p.hash} style={{ listStyle: "none" }}>
              <figure className={styles.print}>
                <div className={styles.printPaper} style={{ transform: `rotate(${(hashAngle(p.hash) * 0.25).toFixed(2)}deg)` }}>
                  <picture>
                    {/* the live plate's phone image is portrait; the grid shows the desktop print */}
                    {isLive ? null : <source media="(max-width: 767px)" srcSet={p.mob.full} />}
                    <img
                      src={p.desk.full}
                      alt={p.alt}
                      width={1280}
                      height={800}
                      loading="lazy"
                      decoding="async"
                    />
                  </picture>
                  <span className={styles.printAnnot}>{`${p.hash}  ${p.stamp}`}</span>
                  {isLive ? (
                    <svg className={styles.printPick} viewBox="0 0 200 140" preserveAspectRatio="none" aria-hidden="true">
                      <path d={LOOP_D} />
                    </svg>
                  ) : null}
                </div>
                <figcaption className={styles.printLabel}>{p.label.toLowerCase()}</figcaption>
              </figure>
            </li>
          );
        })}
      </ol>
      <figure className={styles.sheetLive}>
        <span className={styles.sheetAddr}>
          <Lock size={11} strokeWidth={1.6} aria-hidden="true" />
          {data.liveHost}
        </span>
        <div className={styles.sheetLiveFrame}>
          <picture>
            <source media="(max-width: 767px)" srcSet={live.mob.fullHi ?? live.mob.full} />
            <img src={live.desk.full} alt={live.alt} width={1280} height={800} loading="lazy" decoding="async" />
          </picture>
          <span className={`${styles.mark} ${styles.markStill}`} aria-hidden="true">
            <svg viewBox="0 0 160 70" preserveAspectRatio="none">
              <path d={MARK_D} />
            </svg>
            <span className={styles.markText}>live</span>
          </span>
        </div>
        <figcaption className={styles.srOnly}>{live.caption}</figcaption>
      </figure>
      <div className={`${styles.rulers} ${styles.sheetRulers}`} style={{ left: 0, right: 0, bottom: "auto" }} aria-hidden="true">
        <Rulers data={data} />
      </div>
      <div className={styles.sheetFacts}>
        <Facts data={data} />
      </div>
    </div>
  );
}

export function Facts({ data }: { data: BuildHistory }) {
  const items: [number, string][] = [
    [data.totals.commits, "commits"],
    [data.totals.days, "days"],
    [data.plates.length, "prints"],
  ];
  return (
    <>
      {items.map(([n, k]) => (
        <span key={k} className={styles.fact}>
          <span className={styles.factNum}>{n}</span>
          <span className={styles.factKey}>{k}</span>
        </span>
      ))}
      <a className={styles.visit} href={data.liveUrl} target="_blank" rel="noopener noreferrer">
        visit
        <span aria-hidden="true">→</span>
      </a>
    </>
  );
}
