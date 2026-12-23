import raw from "@/data/build-history/welcome-blossom.json";
import type { BuildHistory } from "./types";

/** The only per-client input. A new client is a new JSON from bake.mjs. */
export const welcomeBlossom = raw as BuildHistory;
