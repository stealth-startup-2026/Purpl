const EASE = "cubic-bezier(.3, 0, .15, 1)";
export const GROW_MS = 440;

/**
 * Moves a window out of the card it was opened from, or back into it. The window
 * keeps its proportions and shows only as much of itself as the card is large,
 * with its picture (`from`) lying on the card's (`to`).
 */
export function grow(panel: HTMLElement, card: HTMLElement, from: HTMLElement, to: HTMLElement, way: "out" | "back") {
  const [whole, picture, sheet, art] = [panel, from, card, to].map((element) => element.getBoundingClientRect());
  const scale = art.width / picture.width;
  const x = art.left + art.width / 2 - whole.left - (picture.left + picture.width / 2 - whole.left) * scale;
  const y = art.bottom - whole.top - (picture.bottom - whole.top) * scale;
  const top = (sheet.top - whole.top - y) / scale, left = (sheet.left - whole.left - x) / scale;
  const right = whole.width - (sheet.right - whole.left - x) / scale, bottom = whole.height - (sheet.bottom - whole.top - y) / scale;
  const small: Keyframe = { transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px)` };
  const large: Keyframe = { transform: "none", clipPath: "inset(0px)" };
  const timing = { duration: GROW_MS, easing: EASE, fill: "both" } as const;
  // The write-up of the card and of the window differ, so the last or first part is a blend of the two.
  panel.animate(way === "out" ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
    { duration: way === "out" ? 120 : GROW_MS, fill: "both" });
  const move = panel.animate(way === "out" ? [{ ...small, transformOrigin: "0 0" }, { ...large, transformOrigin: "0 0" }] : [{ ...large, transformOrigin: "0 0" }, { ...small, transformOrigin: "0 0" }], timing);
  return move;
}
