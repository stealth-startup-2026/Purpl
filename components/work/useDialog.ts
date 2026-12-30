import { useEffect, useRef } from "react";

/** How long a project window takes to come in. */
export const ENTER_MS = 320;

interface Dialog {
  /** On screen, or on its way in. */
  open: boolean;
  /** The element Tab stays inside right now. */
  trap: () => HTMLElement | null;
  /** Where the focus starts, once the window is in. */
  first: () => HTMLElement | null;
  /** Where the focus goes back to, if nothing had it before. */
  home?: () => HTMLElement | null;
  onEscape: () => void;
  /** Any other key. Return true if it was used. */
  onKey?: (event: KeyboardEvent) => boolean;
}

/**
 * What every window over the folder does: takes the focus and gives it back,
 * holds the page still, closes on Escape, and keeps Tab inside.
 */
export function useDialog(dialog: Dialog) {
  // The keys are bound once per opening; the ref lets them see what is current.
  const latest = useRef(dialog);
  latest.current = dialog;
  const { open } = dialog;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => latest.current.first()?.focus(), ENTER_MS);
    const prevOverflow = document.body.style.overflow;
    const prevRootOverflow = document.documentElement.style.overflow;
    // Where the scrollbar takes up room, keep that room, or the page behind
    // jumps sideways as the bar goes and comes back.
    const root = document.documentElement;
    const room = window.innerWidth - root.clientWidth;
    const prevPadding = document.body.style.paddingRight;
    if (room > 0) {
      document.body.style.paddingRight = `${room}px`;
      root.style.setProperty("--scrollbar-room", `${room}px`);
    }
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        latest.current.onEscape();
        return;
      }
      if (latest.current.onKey?.(e)) return;
      const trap = latest.current.trap();
      if (e.key === "Tab" && trap) {
        const focusables = Array.from(trap.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe:not([tabindex="-1"]), video[controls], [tabindex]',
          // Only what Tab really stops at: counting anything else as the last one lets the focus past it and out.
        )).filter((element) => element.getAttribute("tabindex") !== "-1" && !element.closest("[inert], [data-past-end]")
          && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const on = document.activeElement, lost = !trap.contains(on);
        if (e.shiftKey && (lost || on === first)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (lost || on === last)) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevRootOverflow;
      document.body.style.paddingRight = prevPadding;
      root.style.removeProperty("--scrollbar-room");
      // Safari does not focus a link that is pressed, so there may be nothing to go back to.
      const back = before && before !== document.body ? before : latest.current.home?.() ?? before;
      back?.focus({ preventScroll: true });
    };
  }, [open]);
}
