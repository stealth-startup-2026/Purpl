import type { Ref } from "react";
import type { BuildHistory } from "./types";
import { MONTHS } from "./timeline";
import styles from "./ProofSheet.module.css";

/** 0..1 position of a timestamp on the true-time ruler. */
export function timeFrac(data: BuildHistory, t: number) {
  const t0 = data.commits[0].t;
  const t1 = data.commits[data.commits.length - 1].t;
  return (t - t0) / (t1 - t0);
}
/** 0..1 position of commit number (1-based) on the commit ruler. */
export function commitFrac(data: BuildHistory, n: number) {
  return (n - 1) / (data.commits.length - 1);
}

const pct = (f: number) => `${(f * 100).toFixed(3)}%`;

function dayLabel(iso: string) {
  const m = iso.match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${m[2]} ${MONTHS[+m[1] - 1]}` : "";
}

export interface RulerRefs {
  plateTicks?: (el: HTMLSpanElement | null, i: number) => void;
  plateDots?: (el: HTMLSpanElement | null, i: number) => void;
  connectors?: (el: SVGPathElement | null, i: number) => void;
  headTime?: Ref<HTMLSpanElement>;
  headCommit?: Ref<HTMLSpanElement>;
  gap?: Ref<HTMLSpanElement>;
  axis?: Ref<HTMLDivElement>;
}

/**
 * Two rulers: the true-time ruler (8 plate ticks at their real dates, so one
 * long afternoon bunches at the left and the tail stretches out) and the
 * commit ruler (all 125 commits evenly by count; plates are lit dots, the
 * one failed build is a hollow dot). Faint connectors drop from each plate's
 * date and ease across to its commit; the current plate's line is the only
 * bright one. Phones show every 5th commit tick so the ruler stays a ruler.
 */
export function Rulers({ data, refs }: { data: BuildHistory; refs?: RulerRefs }) {
  const plateTimes = data.plates.map((p) => timeFrac(data, Date.parse(p.iso)));
  const plateCommits = data.plates.map((p) => commitFrac(data, p.commit));
  const days = Array.from(new Set(data.plates.map((p) => dayLabel(p.iso))));
  const dayPos = days.map((d) => {
    const i = data.plates.findIndex((p) => dayLabel(p.iso) === d);
    return plateTimes[i];
  });

  return (
    <>
      <div className={styles.timeLine} />
      <div ref={refs?.axis} aria-hidden="true">
        {days.map((d, i) => {
          // keep labels off each other where dates crowd; narrow screens
          // drop the ones that would touch
          const prev = i > 0 ? dayPos[i - 1] : -1;
          if (dayPos[i] - prev < 0.035) return null;
          const crowd = dayPos[i] - prev < 0.12 || (i < days.length - 1 && dayPos[i + 1] - dayPos[i] < 0.12 && i > 0);
          const edge = i === 0 ? styles.axisFirst : i === days.length - 1 ? styles.axisLast : "";
          return (
            <span
              key={d}
              className={`${styles.axisLabel} ${edge} ${crowd ? styles.axisCrowd : ""}`}
              style={{ left: pct(dayPos[i]) }}
            >
              {d}
            </span>
          );
        })}
      </div>
      {plateTimes.map((f, i) => (
        <span
          key={i}
          ref={refs?.plateTicks ? (el) => refs.plateTicks!(el, i) : undefined}
          className={`${styles.tick} ${styles.plateTick}`}
          style={{ left: pct(f) }}
        />
      ))}
      <svg className={styles.connectors} viewBox="0 0 1000 26" preserveAspectRatio="none" aria-hidden="true">
        {plateTimes.map((f, i) => {
          const x1 = (f * 1000).toFixed(1);
          const x2 = (plateCommits[i] * 1000).toFixed(1);
          return (
            <path
              key={i}
              ref={refs?.connectors ? (el) => refs.connectors!(el, i) : undefined}
              d={`M${x1},0 C${x1},13 ${x2},13 ${x2},26`}
            />
          );
        })}
      </svg>
      <div className={styles.commitLine} />
      {data.commits.map((c, i) =>
        c.plate !== undefined || c.failed ? null : (
          <span
            key={c.h}
            className={`${styles.tick} ${styles.cTick} ${i % 5 === 4 ? "" : styles.cTickMinor}`}
            style={{ left: pct(commitFrac(data, i + 1)) }}
          />
        ),
      )}
      {data.commits.map((c, i) =>
        c.failed ? (
          <span key={c.h} className={`${styles.cDot} ${styles.cDotFail}`} style={{ left: pct(commitFrac(data, i + 1)) }} />
        ) : null,
      )}
      {data.plates.map((p, i) => (
        <span
          key={p.hash}
          ref={refs?.plateDots ? (el) => refs.plateDots!(el, i) : undefined}
          className={styles.cDot}
          style={{ left: pct(plateCommits[i]) }}
        />
      ))}
      {refs?.headTime ? <span ref={refs.headTime} className={`${styles.head} ${styles.headTime}`} /> : null}
      {refs?.headCommit ? <span ref={refs.headCommit} className={`${styles.head} ${styles.headCommit}`} /> : null}
      {refs?.gap ? <span ref={refs.gap} className={styles.gap} /> : null}
    </>
  );
}
