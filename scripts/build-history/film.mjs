#!/usr/bin/env node
/**
 * Promo film of the build-history section, rendered frame by frame.
 *
 * A virtual clock (page.clock) drives every time-based loop on the page,
 * and each output frame sets the real scroll position from an eased camera
 * curve, then pins the proof sheet to the matching q through the
 * ?proofhook (so the page's own scroll damping does not depend on how
 * fast the capture runs). Frames are piped straight into ffmpeg.
 *
 *   npm run build && npx next start -p 3237
 *   BH_TOOLS=/private/tmp/bh-tools node scripts/build-history/film.mjs [outDir]
 *
 * Writes <outDir>/film-video.mp4 (no audio) and <outDir>/film-events.json
 * (print changes and phase times, read by film-music.py).
 */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TOOLS = process.env.BH_TOOLS ?? "/private/tmp/bh-tools";
const { chromium } = createRequire(path.join(TOOLS, "package.json"))("playwright");
const out = process.argv[2] ?? "/Users/macbook01/Archive.noindex/purpl/build-history/film";
const url = process.env.URL ?? "http://localhost:3237/build-history?proofhook";
const FPS = 60;
const W = 1920;
const H = 1080;
const LIMIT = process.env.FRAMES ? Number(process.env.FRAMES) : Infinity;
const ONLY = process.env.ONLY ? process.env.ONLY.split(",").map(Number) : null; // seconds to grab as stills
fs.mkdirSync(out, { recursive: true });

/* ---------- camera: (seconds, q) keys; q < 0 is the hero above the section ---------- */
const HERO = -1; // scrollY 0
const KEYS = [
  [0.0, HERO],
  [4.8, HERO], // title card, then the hero holds
  [8.0, 0.03], // slow reveal into the pinned stage
  [31.4, 0.72], // a steady scrub through eight prints
  [34.4, 0.79], // the prints deal out into a contact sheet
  [37.8, 0.815], // linger: the pencil picks the live print
  [40.4, 0.87], // it grows into the live site
  [41.2, 0.88],
  [43.6, 0.91], // pan down the real page
  [45.0, 0.925],
  [46.6, 0.945], // and back up
  [49.4, 0.985], // live mark, facts row
  [50.2, 1.0],
  [56.5, 1.0], // hold, end card
];
const END = KEYS[KEYS.length - 1][0];
const CARD = { in: [0.1, 0.6], out: [2.1, 2.6], page: [2.55, 3.3] };
const ENDCARD = { page: [52.4, 53.6], in: [53.2, 54.0] };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const span = (x, a, b) => clamp((x - a) / (b - a));
const sm = (t) => t * t * (3 - 2 * t);

/* ---------- browser ---------- */
const browser = await chromium.launch({ args: ["--mute-audio", "--use-angle=metal", "--enable-gpu"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.clock.install({ time: new Date("2026-09-09T18:00:00+10:00") });
await page.goto(url, { waitUntil: "networkidle" });
await page.addStyleTag({
  content: `
  html{scrollbar-gutter:auto;scrollbar-width:none}
  #film-card,#film-end{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;opacity:0}
  #film-card .t,#film-end .t{font-weight:300;color:#fff;font-size:3rem;letter-spacing:var(--tracking-title);line-height:1}
  #film-card img{height:26px;width:auto;opacity:.7;margin-top:34px}
  #film-end img{height:44px;width:auto;opacity:.85;margin-bottom:30px}
  #film-end .s{margin-top:22px;font-family:var(--font-jetbrains),monospace;font-size:.78rem;letter-spacing:.08em;color:rgba(255,255,255,.55)}
`,
});
await page.evaluate(() => {
  const card = document.createElement("div");
  card.id = "film-card";
  card.innerHTML = `<div class="t">watch it get built</div><img src="/brand/purpl-mark-white.svg" alt="">`;
  const end = document.createElement("div");
  end.id = "film-end";
  end.innerHTML = `<img src="/brand/purpl_grain_white.png" alt=""><div class="t">purpl.solutions</div><div class="s">sydney web studio</div>`;
  document.body.append(card, end);
});
await page.waitForFunction(() => !!window.__proof);

// geometry from the page's own hook
const top = await page.evaluate(() => (window.__proof.goto(0), window.scrollY));
const bottom = await page.evaluate(() => (window.__proof.goto(1), window.scrollY));
const travel = bottom - top;
console.log({ top, travel });

// warm every asset once (time still flows here) so no frame waits on the network
for (let q = 0; q <= 1.0001; q += 0.01) {
  await page.evaluate((q) => window.__proof.goto(q), q);
  await page.waitForTimeout(25);
}
await page.waitForLoadState("networkidle");
await page.waitForFunction(() => [...document.querySelectorAll("img[data-u]")].every((i) => i.complete), null, { timeout: 20000 }).catch(() => console.log("warm: some images still loading"));
console.log("warm done");
await page.evaluate(() => {
  window.__proof.set(0);
  window.scrollTo({ top: 0, behavior: "instant" });
});
await page.waitForTimeout(400);
await page.clock.pauseAt(new Date("2026-09-09T18:01:00+10:00"));

/* ---------- camera curve: monotone cubic (Fritsch-Carlson) through the keys in scroll px ---------- */
const ky = KEYS.map(([t, q]) => [t, q === HERO ? 0 : top + q * travel]);
const m = (() => {
  const n = ky.length;
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((ky[i + 1][1] - ky[i][1]) / (ky[i + 1][0] - ky[i][0]));
  const mm = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) mm[i] = 0;
    else {
      const h0 = ky[i][0] - ky[i - 1][0];
      const h1 = ky[i + 1][0] - ky[i][0];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      mm[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return mm;
})();
function camY(t) {
  if (t <= ky[0][0]) return ky[0][1];
  for (let i = 0; i < ky.length - 1; i++) {
    const [t0, y0] = ky[i];
    const [t1, y1] = ky[i + 1];
    if (t <= t1) {
      const h = t1 - t0;
      const s = (t - t0) / h;
      const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
      const h10 = s ** 3 - 2 * s ** 2 + s;
      const h01 = -2 * s ** 3 + 3 * s ** 2;
      const h11 = s ** 3 - s ** 2;
      return h00 * y0 + h10 * h * m[i] + h01 * y1 + h11 * h * m[i + 1];
    }
  }
  return ky[ky.length - 1][1];
}

/* ---------- ffmpeg ---------- */
const videoPath = path.join(out, "film-video.mp4");
const ff = ONLY
  ? null
  : spawn(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
        "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-pix_fmt", "yuv420p", "-r", String(FPS), videoPath],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
const ffDone = ff ? new Promise((r) => ff.on("close", r)) : Promise.resolve();
const write = (buf) => new Promise((r) => (ff.stdin.write(buf) ? r() : ff.stdin.once("drain", r)));

const total = Math.min(LIMIT, Math.round(END * FPS));
const frames = ONLY ? ONLY.map((s) => Math.round(s * FPS)) : [...Array(total).keys()];
const events = { fps: FPS, duration: total / FPS, prints: [], phases: {} };
let lastPrint = 0;
let clockMs = 0;
const t0 = Date.now();
for (const f of frames) {
  const t = f / FPS;
  // advance the virtual clock to this frame (1000/60 ms, kept on whole ms)
  const target = Math.round((f * 1000) / FPS);
  if (target > clockMs) {
    await page.clock.runFor(target - clockMs);
    clockMs = target;
  }
  const y = camY(t);
  const q = clamp((y - top) / travel);
  const titleA = sm(span(t, ...CARD.in)) * (1 - sm(span(t, ...CARD.out)));
  const pageA = sm(span(t, ...CARD.page)) * (1 - sm(span(t, ...ENDCARD.page)));
  const endA = sm(span(t, ...ENDCARD.in));
  const titleTrack = 0.06 + 0.1 * (1 - sm(span(t, CARD.in[0], CARD.out[0])));
  const print = await page.evaluate(
    ({ y, q, titleA, pageA, endA, titleTrack }) => {
      window.scrollTo({ top: Math.round(y), behavior: "instant" });
      window.__proof.set(q, 0);
      const card = document.getElementById("film-card");
      card.style.opacity = titleA.toFixed(4);
      card.querySelector(".t").style.letterSpacing = `${titleTrack.toFixed(4)}em`;
      document.getElementById("film-end").style.opacity = endA.toFixed(4);
      const main = document.querySelector("main");
      const nav = document.querySelector('nav[aria-label="Primary"]')?.closest("header");
      for (const el of [main, nav]) if (el) el.style.opacity = pageA.toFixed(4);
      // the print odometer's ones reel: translateY(-pos/11*100%)
      const reel = [...document.querySelectorAll("[class*='metaVal']")][0]?.querySelector("[style*='translate']");
      const mt = reel ? /translate3d\(0px?,\s*(-?[\d.]+)%/.exec(reel.style.transform) : null;
      return mt ? (-Number(mt[1]) / 100) * 11 : 0;
    },
    { y, q, titleA, pageA, endA, titleTrack },
  );
  const pr = Math.round(print);
  if (q >= 0.02 && q < 0.75 && pr !== lastPrint && pr >= 1) {
    events.prints.push({ t: +t.toFixed(3), print: pr, q: +q.toFixed(4) });
    lastPrint = pr;
  }
  // wait (real time) until every requested image has decoded
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => [...document.querySelectorAll("img[data-u]")].every((im) => im.complete));
    if (ok) break;
    await new Promise((r) => setTimeout(r, 15));
  }
  const buf = await page.screenshot({ type: "png" });
  if (ONLY) fs.writeFileSync(path.join(out, `still-${t.toFixed(2)}.png`), buf);
  else await write(buf);
  if (f % 300 === 0) console.log(`frame ${f}/${total} t=${t.toFixed(1)} q=${q.toFixed(3)} print=${print.toFixed(2)} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
if (ff) ff.stdin.end();
await ffDone;
await browser.close();

events.phases = {
  titleIn: CARD.in[0],
  heroIn: CARD.page[0],
  descend: KEYS[1][0],
  scrubStart: KEYS[2][0],
  fanStart: KEYS[3][0],
  sheet: KEYS[4][0],
  growStart: KEYS[5][0],
  live: KEYS[6][0],
  panDown: KEYS[7][0],
  panUp: KEYS[9][0],
  facts: KEYS[10][0] + 0.9, // the live mark draws, then the facts roll
  settled: KEYS[12][0],
  endCard: ENDCARD.in[0],
  end: END,
};
if (!ONLY) fs.writeFileSync(path.join(out, "film-events.json"), JSON.stringify(events, null, 2));
console.log(ONLY ? "stills done" : videoPath, events.prints);
