"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { steps, build } from "@/lib/bhv2/data";
import s from "./page.module.css";

/**
 * Direction B, "drag it".
 *
 * Four turning points, each one picture split down the middle by a handle
 * the reader drags. The reader does the revealing, so the change is
 * something they found rather than an animation they sat through. No
 * browser chrome and no tilt: the shop's own page fills the width.
 */

const PAIRS = [
  { a: 0, b: 1, gap: "78 minutes apart", cap: "Colours and page shapes first, then a whole homepage the same afternoon." },
  { a: 1, b: 4, gap: "8 days apart", cap: "The painted garden panels arrive, made for this shop and no other." },
  { a: 4, b: 5, gap: "4 days apart", cap: "The arch stops being a frame and takes the whole screen." },
  { a: 1, b: 7, gap: "69 days apart", cap: "The first draft beside the shop that is open to customers today." },
];

function Compare({ a, b, mob }: { a: number; b: number; mob: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(52);
  const dragging = useRef(false);

  const move = useCallback((clientX: number) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = ((clientX - r.left) / r.width) * 100;
    setX(Math.min(96, Math.max(4, p)));
  }, []);

  useEffect(() => {
    const up = () => { dragging.current = false; };
    const mv = (e: PointerEvent) => { if (dragging.current) move(e.clientX); };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
  }, [move]);

  const before = steps[a];
  const after = steps[b];

  return (
    <div
      ref={box}
      className={s.pane}
      onPointerDown={(e) => { dragging.current = true; move(e.clientX); }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mob ? before.mob : before.desk} alt={`Welcome Blossom, ${before.name.toLowerCase()}`} loading="lazy" decoding="async" />
      <div className={s.after} style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mob ? after.mob : after.desk} alt={`Welcome Blossom, ${after.name.toLowerCase()}`} loading="lazy" decoding="async" />
      </div>
      <span className={`${s.tag} ${s.tagL}`}>{after.name}</span>
      <span className={`${s.tag} ${s.tagR}`}>{before.name}</span>
      <div className={s.bar} style={{ left: `${x}%` }} />
      <div className={s.grip} style={{ left: `${x}%` }}>&#8596;</div>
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
      <section className={s.open}>
        <p className={s.kick}>Welcome Blossom</p>
        <h1 className={s.hook}>Drag to see what changed.</h1>
        <p className={s.sub}>
          Four moments from one flower shop, from the first afternoon to the day it opened.
        </p>
      </section>

      {PAIRS.map((p, k) => (
        <section key={k} className={s.cmp}>
          <div className={s.head}>
            <h2 className={s.step}>{steps[p.a].name} &rarr; {steps[p.b].name}</h2>
            <span className={s.gap}>{p.gap}</span>
          </div>
          <Compare a={p.a} b={p.b} mob={mob} />
          <p className={s.cap}>{p.cap}</p>
        </section>
      ))}

      <section className={s.quote}>
        <div className={s.qIn}>
          <blockquote className={s.qT}>
            &ldquo;Placeholder: the owner&rsquo;s own sentence about seeing the flowers
            arrive goes here, in her words.&rdquo;
          </blockquote>
          <p className={s.qW}>The owner, Welcome Blossom</p>
          <p className={s.qNote}>Mock only. Nothing real has been written here.</p>
        </div>
      </section>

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
