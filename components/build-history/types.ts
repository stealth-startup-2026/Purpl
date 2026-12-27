/** Shape of data/build-history/<slug>.json, written by scripts/build-history/bake.mjs. */

export interface PlateAssets {
  full: string;
  toe: string;
  mid?: string;
  pan?: string;
  panRatio?: number;
  fullHi?: string;
  panHi?: string;
}

export interface Plate {
  label: string;
  hash: string;
  iso: string;
  stamp: string;
  caption: string;
  commit: number;
  alt: string;
  desk: PlateAssets;
  mob: PlateAssets;
  /** below-the-fold pan: `to` is the desktop pan target, `toMob` the phone one (live plate only) */
  pan: { note: string; to: number; toMob?: number; hash: string; iso: string | null } | null;
  live: string | null;
}

export interface CommitTick {
  h: string;
  t: number;
  failed?: boolean;
  plate?: number;
}

export interface BuildHistory {
  client: string;
  slug: string;
  liveUrl: string;
  liveHost: string;
  devHost: string;
  liveAvg: string;
  totals: { commits: number; days: number; first: string; last: string; plates: number };
  commits: CommitTick[];
  plates: Plate[];
}
