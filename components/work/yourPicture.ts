import { useSyncExternalStore } from "react";
import type { Yours } from "@/lib/yours";

/** The visitor's place as they last saw it, with their name on its sign. Kept for this visit, in this browser only. */
const KEY = "purpl:yours:picture";
const WIDTH = 800;
interface Shot { of: string; src: string }
let kept: Shot | null | undefined;
const listeners = new Set<() => void>();
const labelFor = ({ kind, name }: Yours) => `${kind ?? ""} ${name}`;

function read(): Shot | null {
  if (kept !== undefined) return kept;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null");
    kept = typeof saved?.of === "string" && String(saved.src).startsWith("data:image/") ? saved : null;
  } catch {
    kept = null;
  }
  return kept ?? null;
}

/** Call in the same frame as it was drawn: a moment later the canvas is empty again. */
export function keepPicture(canvas: HTMLCanvasElement, yours: Yours) {
  if (!canvas.width || !canvas.height) return;
  const copy = document.createElement("canvas");
  copy.width = WIDTH;
  copy.height = Math.round((WIDTH * canvas.height) / canvas.width);
  copy.getContext("2d")?.drawImage(canvas, 0, 0, copy.width, copy.height);
  kept = { of: labelFor(yours), src: copy.toDataURL("image/webp", 0.86) };
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Then it lasts until the page is left.
  }
  listeners.forEach((listener) => listener());
}

/** The kind of building they last saw finished, "" for a sign alone, or null if nothing has been yet. */
export const lastBuilt = () => read()?.of.split(" ")[0] ?? null;

/** The picture of exactly these answers, if there is one. */
export function usePictureOf(yours: Yours) {
  const shot = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    read,
    () => null,
  );
  return shot?.of === labelFor(yours) ? shot.src : null;
}
