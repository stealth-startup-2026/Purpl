"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { holdPebble } from "@/components/brand/holdPebble";
import { WordMenu, useLive } from "@/components/brand/WordMenu";
import type { PlaceAnswer } from "@/components/enquiry/b2/scene/place";
import { EMPTY, KINDS, clean, isKind, labelOf } from "@/components/enquiry/b2/sentence";
import { usePicture } from "@/components/enquiry/b2/usePicture";
import { NAME_LIMIT, readYours, useYours, writeYours } from "@/lib/yours";
import { GROW_MS, grow } from "./growFrom";
import { ENTER_MS, useDialog } from "./useDialog";
import { keepPicture, lastBuilt, usePictureOf } from "./yourPicture";
import styles from "./YourSheet.module.css";

const load = () => import("@/components/enquiry/b2/scene/place").then(({ loadPlace }) => loadPlace());
/** How long after the last key a name counts as finished. The contact page waits as long. */
const SETTLE = 900;
/** How long the founders take over a building and its sign, and over a sign alone. */
const BUILT = 5200, SIGNED = 1300;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ownCard = () => document.querySelector<HTMLElement>("[data-yours-card]");

/**
 * The last sheet in the folder, open: the visitor's own project. The founders'
 * plot from the contact page builds what they would like, with their name on it.
 * `direct` is the page at /yours, which may have nothing behind it.
 */
export function YourSheet({ direct = false }: { direct?: boolean }) {
  const router = useRouter();
  const yours = useYours();
  // As typed, spaces and all. Until then, what they typed earlier in the visit.
  const [draft, setDraft] = useState<string | null>(null);
  const [rested, setRested] = useState("");
  const [at, setAt] = useState<PlaceAnswer["at"]>(null);
  const [visible, setVisible] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  /** Once the scripts are awake the site's own list lies over the plain menu. */
  const awake = useLive();
  const shut = useRef<HTMLButtonElement>(null);
  const what = yours.kind ?? "";
  const who = draft ?? yours.name;
  const settledWho = draft === null ? yours.name : rested;

  // The first time, and whenever the choice has changed, it opens on the empty plot and they build. What they have built stays built:
  // the place shows the first answer it is given as finished, sign and all.
  const [begun, setBegun] = useState(false);
  const changed = useRef({ what: "", at: 0 });
  useLayoutEffect(() => {
    const { kind, name } = readYours();
    if ((!kind && !name) || lastBuilt() !== (kind ?? "")) return;
    changed.current = { what: kind ?? "", at: -Infinity };
    setBegun(true);
  }, []);
  /** Goes up to have the place drawn once more, for its picture. */
  const [again, setAgain] = useState(0);
  const answer = useMemo<PlaceAnswer>(
    () => (begun ? { typed: { ...EMPTY, what, who }, settled: { ...EMPTY, what, who: settledWho }, at, opened: false }
      : { typed: EMPTY, settled: EMPTY, at: null, opened: false }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` asks for the same answer anew
    [begun, what, who, settledWho, at, again],
  );
  const { canvas, live, drag } = usePicture(load, answer);
  useEffect(() => {
    if (begun) return;
    if (calm()) { setBegun(true); return; }
    // Without the 3D the finished building is shown instead, so nobody is left with a plot.
    const timer = window.setTimeout(() => setBegun(true), live ? 450 : 6000);
    return () => window.clearTimeout(timer);
  }, [begun, live]);
  // The still only follows the choice, and only downloads, while it can be seen.
  const own = usePictureOf(yours);
  const choice = (begun && own) || `/brand/yours/${(begun && what) || "empty"}.webp`;
  const [still, setStill] = useState<string>(choice);
  if (!live && still !== choice) setStill(choice);

  useEffect(() => {
    if (draft === null) return;
    const timer = window.setTimeout(() => setRested(draft), SETTLE);
    return () => window.clearTimeout(timer);
  }, [draft]);

  // The card keeps a picture of the finished place. Taken in the frame it is drawn in, right after it.
  const taken = useRef("");
  const takePicture = useRef(() => {});
  useEffect(() => {
    takePicture.current = () => {
      if (!canvas.current || !live) return;
      keepPicture(canvas.current, { kind: isKind(what) ? what : null, name: clean(who) });
      taken.current = `${what} ${clean(who)}`;
    };
  });
  useEffect(() => {
    if (!live || !begun || !(what || settledWho)) return;
    if (changed.current.what !== what) changed.current = { what, at: performance.now() };
    const wait = calm() ? 100 : Math.max(SIGNED, BUILT - (performance.now() - changed.current.at));
    const timer = window.setTimeout(() => setAgain((n) => n + 1), wait);
    return () => window.clearTimeout(timer);
  }, [live, begun, what, settledWho]);
  useEffect(() => {
    if (!again) return;
    const frame = requestAnimationFrame(() => takePicture.current());
    return () => cancelAnimationFrame(frame);
  }, [again]);

  // Two 3D pictures never run together, and this one hands its graphics back when it closes.
  useEffect(() => holdPebble(), []);
  useEffect(() => {
    const drawing = canvas.current;
    return () => {
      window.setTimeout(() => {
        if (!drawing?.isConnected) drawing?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      });
    };
  }, [canvas]);

  // Two frames, so there is a first state to move from.
  const place = useRef<HTMLDivElement>(null);
  /** Out of its card, and later back into it. Null when there is no card to be seen, or no movement is wanted. */
  const travel = useRef((way: "out" | "back") => {
    const card = direct || calm() ? null : ownCard();
    const art = card?.querySelector<HTMLElement>("[data-art]");
    if (!panel.current || !place.current || !card || !art) return null;
    const { top, bottom } = card.getBoundingClientRect();
    if (bottom < 0 || top > window.innerHeight) return null;
    return grow(panel.current, card, place.current, art, way);
  });
  useEffect(() => {
    let card: HTMLElement | null = null, timer = 0;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        setVisible(true);
        const moving = travel.current("out");
        // One shop on the screen, not two: it goes once the sheet lies over it. Unseen, not hidden, so it can take the focus back.
        card = direct ? null : ownCard();
        timer = window.setTimeout(() => { if (card) card.style.opacity = "0"; }, moving ? 120 : 0);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      if (card) card.style.opacity = "";
    };
  }, [direct]);

  const closing = useRef(false);
  const close = async () => {
    if (closing.current) return;
    closing.current = true;
    // On its own page (reloaded, or back from contact) the folder is not behind it, so open that.
    if (direct) { router.replace("/#folder-projects"); return; }
    // Typed and closed at once: the sign goes with them, if the building is up.
    if (live && begun && taken.current !== `${what} ${clean(who)}` && performance.now() - changed.current.at > BUILT - 700) {
      setAgain((n) => n + 1);
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    }
    const back = travel.current("back");
    if (back) {
      setVisible(false);
      window.setTimeout(() => ownCard()?.style.removeProperty("opacity"), GROW_MS * 0.66);
      await back.finished.catch(() => {});
    }
    router.back();
  };
  const placed = useRef(false);
  useDialog({
    open: visible,
    trap: () => panel.current,
    first: () => {
      // On a phone the title box would bring the keyboard up over the picture.
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return shut.current;
      placed.current = document.activeElement !== title.current;
      return title.current;
    },
    home: ownCard,
    onEscape: close,
  });

  const type = (value: string) => {
    if (draft === null) setRested(yours.name);
    setDraft(value);
    setBegun(true);
    setAt("who");
    writeYours({ name: clean(value) });
  };

  // A press that began inside, such as a turn of the place, never closes it.
  const outside = useRef(false);

  return (
    <div
      className={styles.overlay}
      data-visible={visible}
      data-from-card={!direct}
      style={{ transitionDuration: `${ENTER_MS}ms` }}
      onPointerDown={(e) => { outside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (outside.current && e.target === e.currentTarget) close(); }}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-label="yours" data-menu-bounds className={styles.panel} style={{ transitionDuration: `${ENTER_MS}ms` }}>
        <div className={styles.header}>
          <label htmlFor="yours-name" className={styles.unseen}>your business</label>
          {/* The same words again, unseen, so the box is always as tall as they are. */}
          <div className={styles.name} data-words={who}>
            <textarea
              ref={title}
              id="yours-name"
              rows={1}
              value={who}
              maxLength={NAME_LIMIT}
              placeholder="your business"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="next"
              onChange={(e) => type(e.target.value.replace(/[\r\n]+/g, " "))}
              onFocus={(e) => {
                // Put here by the window opening: the plot stays as it is until they do something.
                if (placed.current) e.target.setSelectionRange(who.length, who.length);
                else setAt("who");
                placed.current = false;
              }}
              onBlur={() => { setRested(who); setAt(null); }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
                e.preventDefault();
                menu.current?.focus();
              }}
            />
          </div>
          <div className={styles.line}>
            <label htmlFor="yours-kind">i&rsquo;d like</label>
            <span className={styles.pick}>
              <select
                id={awake ? undefined : "yours-kind"}
                inert={awake}
                value={what}
                onChange={(e) => { if (isKind(e.target.value)) { setBegun(true); writeYours({ kind: e.target.value }); } }}
                onFocus={() => setAt("what")}
                onBlur={() => setAt(null)}
              >
                {/* Shows until there is a choice, but cannot be picked. */}
                <option value="" disabled hidden>something</option>
                {KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
              </select>
              {awake && (
                <WordMenu
                  ref={menu}
                  id="yours-kind"
                  value={isKind(what) ? what : ""}
                  said="i'd like"
                  onPick={(kind) => { setBegun(true); writeYours({ kind }); }}
                  onFocus={() => setAt("what")}
                  onBlur={() => setAt(null)}
                />
              )}
              <span className={styles.twin} aria-hidden="true"><i>{labelOf(what) || "something"}</i><ChevronDown strokeWidth={1.8} /></span>
            </span>
          </div>
        </div>
        <div ref={place} className={styles.place} data-live={live} aria-hidden="true" {...drag}>
          <picture>
            <img src={still} alt="" className={styles.still} />
          </picture>
          <canvas ref={canvas} className={styles.canvas} />
        </div>
        <div className={styles.foot}>
          {/* A plain link: a soft move to another page would leave this window up on top of it. */}
          <a href={what ? `/contact?what=${what}` : "/contact"}>contact</a>
        </div>
        <button ref={shut} type="button" onClick={close} aria-label="Close" className={styles.close}>
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
