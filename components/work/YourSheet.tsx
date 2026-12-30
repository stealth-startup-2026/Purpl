"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { holdPebble } from "@/components/brand/holdPebble";
import type { PlaceAnswer } from "@/components/enquiry/b2/scene/place";
import { EMPTY, KINDS, clean, isKind, labelOf } from "@/components/enquiry/b2/sentence";
import { usePicture } from "@/components/enquiry/b2/usePicture";
import { NAME_LIMIT, useYours, writeYours } from "@/lib/yours";
import { ENTER_MS, useDialog } from "./useDialog";
import styles from "./YourSheet.module.css";

const load = () => import("@/components/enquiry/b2/scene/place").then(({ loadPlace }) => loadPlace());
/** How long after the last key a name counts as finished. The contact page waits as long. */
const SETTLE = 900;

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
  const menu = useRef<HTMLSelectElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  const what = yours.kind ?? "";
  const who = draft ?? yours.name;
  const settledWho = draft === null ? yours.name : rested;

  const answer = useMemo<PlaceAnswer>(
    () => ({ typed: { ...EMPTY, what, who }, settled: { ...EMPTY, what, who: settledWho }, at, opened: false }),
    [what, who, settledWho, at],
  );
  const { canvas, live, drag } = usePicture(load, answer);
  // The still only follows the choice, and only downloads, while it can be seen.
  const choice = what || "empty";
  const [still, setStill] = useState<string>(choice);
  if (!live && still !== choice) setStill(choice);

  useEffect(() => {
    if (draft === null) return;
    const timer = window.setTimeout(() => setRested(draft), SETTLE);
    return () => window.clearTimeout(timer);
  }, [draft]);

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
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setVisible(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const close = () => {
    // On its own page (reloaded, or back from contact) the folder is not behind it, so open that.
    if (direct) router.replace("/#folder-projects");
    else router.back();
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
    home: () => document.querySelector<HTMLElement>("[data-yours-card]"),
    onEscape: close,
  });

  const type = (value: string) => {
    if (draft === null) setRested(yours.name);
    setDraft(value);
    setAt("who");
    writeYours({ name: clean(value) });
  };

  // A press that began inside, such as a turn of the place, never closes it.
  const outside = useRef(false);

  return (
    <div
      className={styles.overlay}
      data-visible={visible}
      style={{ transitionDuration: `${ENTER_MS}ms` }}
      onPointerDown={(e) => { outside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (outside.current && e.target === e.currentTarget) close(); }}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-label="yours" className={styles.panel} style={{ transitionDuration: `${ENTER_MS}ms` }}>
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
                ref={menu}
                id="yours-kind"
                value={what}
                onChange={(e) => { if (isKind(e.target.value)) writeYours({ kind: e.target.value }); }}
                onFocus={() => setAt("what")}
                onBlur={() => setAt(null)}
              >
                {/* Shows until there is a choice, but cannot be picked. */}
                <option value="" disabled hidden>something</option>
                {KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
              </select>
              <span className={styles.twin} aria-hidden="true"><i>{labelOf(what) || "something"}</i><ChevronDown strokeWidth={1.8} /></span>
            </span>
          </div>
        </div>
        <div className={styles.place} data-live={live} aria-hidden="true" {...drag}>
          <picture>
            <img src={`/lab/enquiry/b2/${still}-phone.webp`} alt="" className={styles.still} />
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
