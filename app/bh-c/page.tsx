"use client";

import { useEffect, useRef, useState } from "react";
import { steps, build } from "@/lib/bhv2/data";
import s from "./page.module.css";

/**
 * Direction C, "the job docket".
 *
 * The build as a printed work order on a roll of paper: dated line
 * entries, a small flat picture pinned beside each, and a delivered stamp
 * at the end. Each row presses itself onto the page as it arrives, like
 * something typed in at the time rather than designed afterwards.
 */

function Row({ n, children }: { n: number; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setOn(true); }),
      { rootMargin: "0px 0px -18% 0px", threshold: 0.15 }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={el}
      className={`${s.row} ${on ? s.rowOn : ""}`}
      style={{ transitionDelay: `${Math.min(n, 3) * 40}ms` }}
    >
      {children}
    </div>
  );
}

export default function Page() {
  const [mob, setMob] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setMob(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <main className={s.root}>
      <div className={s.roll}>
        <div className={s.perf} />

        <header className={s.head}>
          <p className={s.job}>Job 0042 &middot; purpl</p>
          <h1 className={s.title}>Welcome Blossom</h1>
          <p className={s.trade}>Florist &middot; Penshurst, Sydney</p>
        </header>

        <div className={s.meta}>
          <div className={s.cell}><p className={s.cellK}>Opened</p><p className={s.cellV}>2 July 2026</p></div>
          <div className={s.cell}><p className={s.cellK}>Delivered</p><p className={s.cellV}>9 September 2026</p></div>
          <div className={s.cell}><p className={s.cellK}>Versions</p><p className={s.cellV}>{build.versions} shown to the owner</p></div>
        </div>

        {steps.map((x, k) => (
          <Row key={x.n} n={k}>
            <p className={s.when}>
              {x.day}
              <span className={s.whenN}>{x.clock}</span>
            </p>
            <div className={s.what}>
              <h2 className={s.name}>{x.name}</h2>
              <p className={s.said}>{x.said}</p>
            </div>
            <div className={s.pin}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mob ? x.mob : x.desk}
                alt={`Welcome Blossom, ${x.name.toLowerCase()}`}
                loading={k < 2 ? "eager" : "lazy"}
                decoding="async"
              />
            </div>
          </Row>
        ))}

        <div className={s.stampRow}>
          <span className={s.stamp}>DELIVERED</span>
          <p className={s.live}>
            Open to customers at{" "}
            <a href={build.liveUrl} target="_blank" rel="noopener noreferrer">{build.host}</a>
          </p>
        </div>

        <div className={s.facts}>
          <div className={s.fact}><p className={s.factN}>78</p><p className={s.factK}>minutes to a homepage</p></div>
          <div className={s.fact}><p className={s.factN}>{build.versions}</p><p className={s.factK}>versions she saw</p></div>
          <div className={s.fact}><p className={s.factN}>{build.days}</p><p className={s.factK}>days to open</p></div>
          <div className={s.fact}><p className={s.factN}>0</p><p className={s.factK}>templates used</p></div>
        </div>

        <div className={s.end}>
          <h2 className={s.endH}>Open a docket for your shop.</h2>
          <a className={s.cta} href={build.liveUrl} target="_blank" rel="noopener noreferrer">
            See it live
          </a>
        </div>

        <div className={s.perf} />
      </div>
    </main>
  );
}
