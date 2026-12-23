#!/usr/bin/env node
/**
 * Review stills of the proof sheet at fixed q through the window.__proof
 * hook (dev server, or a prod build opened with ?proofhook).
 *   BH_TOOLS=/private/tmp/bh-tools node scripts/build-history/shoot.mjs [url] [outDir] [prefix]
 */
import { createRequire } from "node:module";
import path from "node:path";
const TOOLS = process.env.BH_TOOLS ?? "/private/tmp/bh-tools";
const { chromium } = createRequire(path.join(TOOLS, "package.json"))("playwright");

const url = process.argv[2] ?? "http://localhost:3227/build-history";
const out = process.argv[3] ?? "/Users/macbook01/Documents/screenshots.noindex/claude/purpl-build-history";
const prefix = process.argv[4] ?? "build";
const qs = (process.env.QS ?? "0.03,0.1,0.3,0.42,0.6,0.805,0.9,1").split(",").map(Number);
const sizes = (process.env.SIZES ?? "desk,mob").split(",");
const VP = { desk: { width: 1440, height: 900 }, mob: { width: 390, height: 844 } };

const browser = await chromium.launch({ args: ["--mute-audio", "--use-angle=metal", "--enable-gpu"] });
for (const size of sizes) {
  const ctx = await browser.newContext({
    viewport: VP[size],
    deviceScaleFactor: size === "mob" ? 3 : 1,
    isMobile: size === "mob",
    hasTouch: size === "mob",
  });
  const page = await ctx.newPage();
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && console.log(`[${size}] ${m.type()}: ${m.text().slice(0, 300)}`));
  await page.goto(url, { waitUntil: "networkidle" });
  // no reserved scrollbar gutter in captures (headless shows classic scrollbars)
  await page.addStyleTag({ content: "html{scrollbar-gutter:auto;scrollbar-width:none}" });
  await page.waitForFunction(() => !!window.__proof, null, { timeout: 20000 });
  for (const q of qs) {
    await page.evaluate((q) => window.__proof.goto(q), q);
    await page.waitForTimeout(120);
    await page.evaluate((q) => window.__proof.set(q), q);
    await page.waitForFunction(() => [...document.querySelectorAll("img[data-u]")].every((i) => i.complete), null, { timeout: 15000 }).catch(() => console.log("img wait timeout"));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const name = `${prefix}-${size}-q${String(Math.round(q * 1000)).padStart(4, "0")}.png`;
    await page.screenshot({ path: path.join(out, name) });
    console.log(name);
  }
  await ctx.close();
}
await browser.close();
