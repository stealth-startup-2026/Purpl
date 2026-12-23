#!/usr/bin/env node
/**
 * Deterministic pitch video of the proof sheet: every frame is rendered
 * through window.__proof.set(q, s) (prod build opened with ?proofhook, or
 * the dev server), screenshotted, and encoded with ffmpeg. No screen
 * recording, so no dropped frames and the same output every run.
 *
 *   BH_TOOLS=/private/tmp/bh-tools node scripts/build-history/video.mjs desk|mob [outDir]
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TOOLS = process.env.BH_TOOLS ?? "/private/tmp/bh-tools";
const { chromium } = createRequire(path.join(TOOLS, "package.json"))("playwright");
const size = process.argv[2] ?? "desk";
const out = process.argv[3] ?? "/Users/macbook01/Archive.noindex/purpl/build-history/video";
const url = process.env.URL ?? "http://localhost:3227/build-history?proofhook";
const FPS = 60;

/* (seconds, q, flick) keys, matched to timeline.ts PH. Plates develop at
   the speed a slow reader scrolls; Garden to Arch is a fast flick
   (shortened develop windows). */
const KEYS = [
  [0.0, 0.0, 0],
  [0.6, 0.0, 0],
  [2.2, 0.139, 0],
  [4.4, 0.228, 0],
  [7.2, 0.365, 0],
  [9.0, 0.454, 0],
  [10.0, 0.543, 1],
  [12.0, 0.631, 0],
  [14.4, 0.72, 0],
  [16.6, 0.79, 0],
  [18.4, 0.813, 0],
  [20.6, 0.87, 0],
  [22.8, 0.91, 0],
  [23.8, 0.925, 0],
  [25.2, 0.945, 0],
  [27.6, 0.985, 0],
  [28.4, 1.0, 0],
  [30.0, 1.0, 0],
];
const sm = (t) => t * t * (3 - 2 * t);
function at(sec) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [t0, q0, s0] = KEYS[i];
    const [t1, q1, s1] = KEYS[i + 1];
    if (sec <= t1) {
      const u = sm(Math.min(1, Math.max(0, (sec - t0) / (t1 - t0))));
      return [q0 + (q1 - q0) * u, s0 + (s1 - s0) * u];
    }
  }
  const last = KEYS[KEYS.length - 1];
  return [last[1], last[2]];
}

const VP = { desk: { width: 1440, height: 900, dpr: 1 }, mob: { width: 390, height: 844, dpr: 2 } }[size];
const frames = path.join(out, `frames-${size}`);
fs.rmSync(frames, { recursive: true, force: true });
fs.mkdirSync(frames, { recursive: true });

const browser = await chromium.launch({ args: ["--mute-audio", "--use-angle=metal", "--enable-gpu"] });
const ctx = await browser.newContext({
  viewport: { width: VP.width, height: VP.height },
  deviceScaleFactor: VP.dpr,
  isMobile: size === "mob",
  hasTouch: size === "mob",
});
const page = await ctx.newPage();
await page.goto(url, { waitUntil: "networkidle" });
// no reserved scrollbar gutter in captures (headless shows classic scrollbars)
await page.addStyleTag({ content: "html{scrollbar-gutter:auto;scrollbar-width:none}" });
await page.waitForFunction(() => !!window.__proof);
// warm every asset once so no frame waits on the network
for (let q = 0; q <= 1.0001; q += 0.01) await page.evaluate((q) => window.__proof.goto(q), q);
await page.evaluate(() => window.__proof.goto(0));
await page.waitForTimeout(600);

const total = Math.round(KEYS[KEYS.length - 1][0] * FPS);
const t0 = Date.now();
for (let f = 0; f < total; f++) {
  const [q, s] = at(f / FPS);
  await page.evaluate(([q, s]) => window.__proof.set(q, s), [q, s]);
  await page.waitForFunction(() => [...document.querySelectorAll("img[data-u]")].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(frames, `${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 92 });
  if (f % 120 === 0) console.log(`frame ${f}/${total} q=${q.toFixed(3)} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close();

const mp4 = path.join(out, `proof-sheet-${size}.mp4`);
execFileSync("ffmpeg", [
  "-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "%05d.jpg"),
  "-c:v", "libx264", "-preset", "slow", "-crf", size === "mob" ? "20" : "18", "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", mp4,
]);
console.log(mp4, (fs.statSync(mp4).size / 1e6).toFixed(1), "MB");
