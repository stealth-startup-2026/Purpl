#!/usr/bin/env node
/**
 * Bake the "Proof sheet" assets for one client build history.
 *
 * Reads the capture manifest (data/build-history/<slug>.manifest.json),
 * the raw 2x captures in Archive.noindex, and the client repo's git log
 * (read only), then writes:
 *   public/build-history/<slug>/plates/NN-{toe,mid,full}-{1280,720}.<hash>.webp
 *   public/build-history/<slug>/plates/NN-pan-{1280,720}.<hash>.webp   (pan plates)
 *   data/build-history/<slug>.json                                      (component input)
 * File names carry a content hash, so /build-history/* is served immutable
 * (next.config.ts). Stale plates are removed on every bake.
 *
 * The toe and mid frames are the "developing print" ladder, baked OPAQUE
 * over the paper colour: toe holds only the shadows in a violet duotone,
 * mid holds shadows and midtones at half tint over the toe. Each one fades
 * in over the one below, so no transparency is needed. Very pale pages get
 * a levels stretch first so their nav, headings and footer still develop.
 *
 * The live plate on phones is the real phone layout (390x844 capture of
 * the live site), so the last print ends as the site on the phone.
 *
 * TOOLS: sharp and playwright are NOT site dependencies. The bake, shoot
 * and video scripts load them from a throwaway install:
 *   mkdir -p /private/tmp/bh-tools && (cd /private/tmp/bh-tools && npm i sharp@0.35.6 playwright@1.60.0)
 *   BH_TOOLS=/private/tmp/bh-tools node scripts/build-history/bake.mjs
 * Raw captures live in ~/Archive.noindex/purpl/build-history (raw/, full/,
 * live-full-2x.png, raw/live-mob-3x.png, live-mob-full-3x.png).
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const TOOLS = process.env.BH_TOOLS ?? "/private/tmp/bh-tools";
const require = createRequire(path.join(TOOLS, "package.json"));
const sharp = require("sharp");

const SLUG = "welcome-blossom";
const REPO = process.env.BH_REPO ?? "/Users/macbook01/projects/welcome-blossom";
const ARCHIVE = process.env.BH_ARCHIVE ?? "/Users/macbook01/Archive.noindex/purpl/build-history";
const HEAD = "4511a12";

/* The 8 plates. `frame` is the capture manifest frame number; only frames
   whose change is visible above the fold get a develop beat. Changes that
   landed below the fold ride on a plate as a pan of its full-page capture. */
const PLATES = [
  { label: "Shell", frame: 1 },
  { label: "Home", frame: 2 },
  { label: "Contrast", frame: 6 },
  { label: "Radii", frame: 8, pan: { sha: "fec5b38", noteSha: "9deec67", note: "photos", to: 0.52 } },
  { label: "Garden", frame: 9 },
  { label: "Arch", frame: 14 },
  { label: "Hero", frame: 17 },
  { label: "Live", frame: 21, pan: { sha: "live", noteSha: "59e14ff", note: "own photos", to: 0.6, toMob: 0.88 } },
];

const DEEP = [0x22, 0x08, 0x3f];
/** css px of the live phone page kept for its pan (down to the shop's photos) */
const MOB_PAN_CSS = 2700;
const LAV = [0xb7, 0x98, 0xf3];

const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, `data/build-history/${SLUG}.manifest.json`), "utf8"),
);
const outDir = path.join(ROOT, `public/build-history/${SLUG}/plates`);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.join(ROOT, "data/build-history"), { recursive: true });

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

const PAPER = [0xf2, 0xec, 0xe4];

/** Mean luminance 0..1 of a raw RGB buffer. */
function meanLum(raw) {
  let t = 0;
  for (let i = 0; i < raw.length; i += 3) t += 0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2];
  return t / (raw.length / 3) / 255;
}

/**
 * Toe / mid ladder from a raw RGB buffer, composited opaque. Toe is the
 * duotone over paper; mid is the half-tint layer over the toe composite.
 * `stretch` maps luminance 0.7..1 to 0..1 first (for near-white pages).
 */
function ladder(raw, stretch) {
  const toe = Buffer.alloc(raw.length);
  const mid = Buffer.alloc(raw.length);
  for (let i = 0; i < raw.length; i += 3) {
    const r = raw[i], g = raw[i + 1], b = raw[i + 2];
    let L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (stretch) L = Math.min(1, Math.max(0, (L - 0.7) / 0.3));
    const D = 1 - L; // density
    // duotone: dense areas to deep violet, thin areas to lavender
    const k = smooth(0.15, 0.95, D);
    const dr = lerp(LAV[0], DEEP[0], k), dg = lerp(LAV[1], DEEP[1], k), db = lerp(LAV[2], DEEP[2], k);
    const at = smooth(0.3, 0.85, D) * 0.94;
    const tr = lerp(PAPER[0], dr, at), tg = lerp(PAPER[1], dg, at), tb = lerp(PAPER[2], db, at);
    toe[i] = tr; toe[i + 1] = tg; toe[i + 2] = tb;
    const am = smooth(0.06, 0.5, D);
    mid[i] = lerp(tr, lerp(r, dr, 0.5), am);
    mid[i + 1] = lerp(tg, lerp(g, dg, 0.5), am);
    mid[i + 2] = lerp(tb, lerp(b, db, 0.5), am);
  }
  return { toe, mid };
}

/** Write a webp under a content-hashed name; returns its public URL. */
async function emit(base, pipeline) {
  const buf = await pipeline.toBuffer();
  const h = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8);
  const name = `${base}.${h}.webp`;
  fs.writeFileSync(path.join(outDir, name), buf);
  return `/build-history/${SLUG}/plates/${name}`;
}

async function bakeSet(nn, src, w, h, { stages, fullQ, stretchOverride }) {
  const base = sharp(src).resize(w, h, { fit: "cover", position: "top" });
  const out = { full: await emit(`${nn}-full-${w}`, base.clone().webp({ quality: fullQ })) };
  const { data } = await base.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const stretch = stretchOverride ?? meanLum(data) > 0.88;
  const lad = ladder(data, stretch);
  for (const s of stages) {
    out[s] = await emit(`${nn}-${s}-${w}`, sharp(lad[s], { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 72 }));
  }
  return { out, stretch };
}

async function bakePlate(idx, plate) {
  const fr = manifest.frames.find((f) => f.n === plate.frame);
  const nn = String(idx + 1).padStart(2, "0");
  const live = fr.phase === "live";
  const rawPath = path.join(ARCHIVE, "raw", live ? "live.png" : `${fr.sha7}.png`);
  const files = {};
  let stretched = false;
  for (const w of [1280, 720]) {
    const mobLive = live && w === 720;
    // phones get the real phone layout for the live plate
    const src = mobLive ? path.join(ARCHIVE, "raw", "live-mob-3x.png") : rawPath;
    const h = mobLive ? Math.round((w * 844) / 390) : Math.round((w * 10) / 16);
    const { out, stretch } = await bakeSet(nn, src, w, h, {
      stages: w === 1280 ? ["toe", "mid"] : ["toe"],
      fullQ: w === 1280 ? 80 : 74,
    });
    stretched ||= stretch;
    if (plate.pan) {
      const full = mobLive
        ? path.join(ARCHIVE, "live-mob-full-3x.png")
        : plate.pan.sha === "live"
          ? path.join(ARCHIVE, "live-full-2x.png")
          : path.join(ARCHIVE, "full", `${plate.pan.sha}.png`);
      const meta = await sharp(full).metadata();
      // the phone pan never goes past the shop's photos, so keep only the
      // top MOB_PAN_CSS px of the page (the file is a third of the size)
      const cropH = mobLive ? Math.min(meta.height, Math.round((MOB_PAN_CSS * meta.width) / 390)) : meta.height;
      const pipe = sharp(full)
        .extract({ left: 0, top: 0, width: meta.width, height: cropH })
        .resize({ width: w })
        .webp({ quality: mobLive ? 64 : w === 1280 ? 76 : 70 });
      out.pan = await emit(`${nn}-pan-${w}`, pipe);
      out.panRatio = +(cropH / meta.width).toFixed(4);
    }
    files[w] = out;
  }
  if (live) {
    // the live print grows to ~1200 css px on desktop and ~310 css px on
    // phones; hi-density screens get real pixels, chosen once at load
    files[1280].fullHi = await emit(`${nn}-full-1920`, sharp(rawPath).resize(1920, 1200, { fit: "cover", position: "top" }).webp({ quality: 78 }));
    files[1280].panHi = await emit(`${nn}-pan-1920`, sharp(path.join(ARCHIVE, "live-full-2x.png")).resize({ width: 1920 }).webp({ quality: 72 }));
    files[720].fullHi = await emit(`${nn}-full-1080`, sharp(path.join(ARCHIVE, "raw", "live-mob-3x.png")).resize(1080, Math.round((1080 * 844) / 390), { fit: "cover", position: "top" }).webp({ quality: 74 }));
    // the phone pan stays at 720: watercolour pages compress poorly and the
    // pan is in motion, so the 1080 version cost 110 KB for little gain
  }
  return { nn, fr, files, stretched };
}

function sydney(iso) {
  // ISO strings already carry +10:00; format as "02 Jul 14:26".
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1];
  return { y: +m[1], mo: +m[2], d: +m[3], hh: +m[4], mm: +m[5], text: `${m[3]} ${mon} ${m[4]}:${m[5]}`, mon };
}

function spoken(iso) {
  const s = sydney(iso);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const h12 = ((s.hh + 11) % 12) + 1;
  return `${s.d} ${months[s.mo - 1]} ${s.y}, ${h12}:${String(s.mm).padStart(2, "0")} ${s.hh >= 12 ? "pm" : "am"}`;
}

const log = execFileSync("git", ["-C", REPO, "log", "--reverse", "--date-order", "--format=%h %aI", HEAD], {
  encoding: "utf8",
})
  .trim()
  .split("\n")
  .map((l) => {
    const [h, iso] = l.split(" ");
    return { h: h.slice(0, 7), iso };
  });

const failed = new Set((manifest.totals.skipped ?? []).map((s) => s.sha7));

const plates = [];
for (let i = 0; i < PLATES.length; i++) {
  const p = PLATES[i];
  const { fr, files, stretched } = await bakePlate(i, p);
  if (stretched) console.log(`plate ${i + 1} ${p.label}: pale page, levels stretched`);
  const when = sydney(fr.date);
  const commitIndex = log.findIndex((c) => c.h === fr.sha7);
  if (commitIndex < 0) throw new Error(`commit ${fr.sha7} not in log`);
  plates.push({
    label: p.label,
    hash: fr.sha7,
    iso: fr.date,
    stamp: when.text,
    caption: fr.caption,
    commit: commitIndex + 1,
    alt: `${manifest.client} home page at commit ${fr.sha7}, ${spoken(fr.date)}`,
    desk: files[1280],
    mob: files[720],
    pan: p.pan
      ? {
          note: p.pan.note,
          to: p.pan.to,
          ...(p.pan.toMob !== undefined ? { toMob: p.pan.toMob } : {}),
          hash: p.pan.noteSha,
          iso: manifest.frames.find((f) => f.sha7 === p.pan.noteSha)?.date ?? null,
        }
      : null,
    live: fr.phase === "live" ? fr.capturedFrom : null,
  });
}

/* Average colour of the live fold, for the table reflection under the
   growing live print ("the screen becomes the light"). */
const stats = await sharp(path.join(ARCHIVE, "raw", "live.png")).resize(64, 40).stats();
const avg = stats.channels.slice(0, 3).map((c) => Math.round(c.mean));

const data = {
  client: manifest.client,
  slug: SLUG,
  liveUrl: manifest.liveUrl,
  liveHost: new URL(manifest.liveUrl).host,
  devHost: "localhost:3000",
  liveAvg: `rgb(${avg.join(",")})`,
  totals: {
    commits: log.length,
    days: manifest.totals.days,
    first: manifest.totals.firstCommit,
    last: manifest.totals.lastCommit,
    plates: plates.length,
  },
  commits: log.map((c) => ({
    h: c.h,
    t: Date.parse(c.iso),
    ...(failed.has(c.h) ? { failed: true } : {}),
    ...(plates.some((p) => p.hash === c.h) ? { plate: plates.findIndex((p) => p.hash === c.h) } : {}),
  })),
  plates,
};

fs.writeFileSync(path.join(ROOT, `data/build-history/${SLUG}.json`), JSON.stringify(data, null, 1) + "\n");
console.log(`baked ${plates.length} plates, ${log.length} commits, live avg ${data.liveAvg}`);
