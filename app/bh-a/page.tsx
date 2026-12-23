"use client";

import { useEffect, useRef, useState } from "react";
import { steps, build } from "@/lib/bhv2/data";
import s from "./page.module.css";

/**
 * Direction A, "in place".
 *
 * One browser frame, flat and square, holds still in the middle of the
 * screen while the site inside it changes. Nothing slides past, nothing
 * tilts: you are watching the same page get built, which is the thing the
 * page claims to show. The words beside it are what a shop owner would
 * say, not what we called the commits.
 */
export default function Page() {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [mob, setMob] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setMob(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = track.current;
      if (!el) return;
      const top = el.offsetTop;
      const span = el.offsetHeight - window.innerHeight;
      const p = (window.scrollY - top) / Math.max(1, span);
      const clamped = Math.min(0.9999, Math.max(0, p));
      setI(Math.floor(clamped * steps.length));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const step = steps[i];

  return (
    <main className={s.root}>
      <section className={`${s.wrap} ${s.open}`}>
        <p className={s.kick}>Welcome Blossom</p>
        <h1 className={s.hook}>
          A homepage in <em>78 minutes</em>. Open to customers in {build.days} days.
        </h1>
        <p className={s.sub}>
          Eight versions of one flower shop, in the order the owner saw them.
        </p>
      </section>

      <div ref={track} className={s.track} style={{ height: `${steps.length * 100}vh` }}>
        <div className={`${s.wrap} ${s.stage}`}>
          <div className={s.side}>
            <p className={s.num}>
              {String(step.n).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}
            </p>
            <div className={s.names}>
              {steps.map((x, k) => (
                <h2 key={x.n} className={`${s.name} ${k === i ? s.nameOn : ""}`}>{x.name}</h2>
              ))}
            </div>
            <div className={s.saids}>
              {steps.map((x, k) => (
                <p key={x.n} className={`${s.said} ${k === i ? s.saidOn : ""}`}>{x.said}</p>
              ))}
            </div>
            <p className={s.when}>{step.day}, {step.clock}</p>
          </div>

          <div>
            <div className={s.frame}>
              <div className={s.bar}>
                <span className={s.dot} /><span className={s.dot} /><span className={s.dot} />
                <span className={s.addr}>{build.host}</span>
              </div>
              <div className={s.shot}>
                {steps.map((x, k) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={x.n}
                    src={mob ? x.mob : x.desk}
                    alt={`Welcome Blossom, ${x.name.toLowerCase()}`}
                    className={k === i ? s.shotOn : ""}
                    loading={k < 2 ? "eager" : "lazy"}
                    decoding="async"
                  />
                ))}
              </div>
            </div>
            <div className={s.rail}>
              {steps.map((x, k) => (
                <span key={x.n} className={`${s.tick} ${k <= i ? s.tickOn : ""}`} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className={s.wrap}>
        <div className={s.facts}>
          <div className={s.fact}><p className={s.factN}>78</p><p className={s.factK}>minutes to a homepage</p></div>
          <div className={s.fact}><p className={s.factN}>{build.versions}</p><p className={s.factK}>versions she saw</p></div>
          <div className={s.fact}><p className={s.factN}>{build.days}</p><p className={s.factK}>days to open</p></div>
          <div className={s.fact}><p className={s.factN}>0</p><p className={s.factK}>templates used</p></div>
        </div>
        <div className={s.end}>
          <h2 className={s.endH}>Your shop could be the next one on this page.</h2>
          <a className={s.cta} href={build.liveUrl} target="_blank" rel="noopener noreferrer">
            See it live
          </a>
        </div>
      </section>
    </main>
  );
}
