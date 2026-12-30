"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { X, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { YouTubeStage } from "./YouTubeStage";
import { VideoStage } from "./VideoStage";
import type { Project } from "./projects";
import styles from "./ProjectModal.module.css";

interface Props {
  project: Project | null;
  onClose: () => void;
  /** The project is the page itself, not a window over the homepage. */
  standalone?: boolean;
}

const ENTER_MS = 320;
const EXIT_MS = 220;
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

export function ProjectModal({ project, onClose, standalone = false }: Props) {
  const [renderProject, setRenderProject] = useState<Project | null>(project);
  // A project's own page is in the server's HTML, so it starts shown: hidden, it
  // would stay a blank screen until every script had run.
  const [visible, setVisible] = useState(standalone);
  const [activeIdx, setActiveIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const pressedOutside = useRef(false);
  const closedAt = useRef(-Infinity);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [thumbScroll, setThumbScroll] = useState({ prev: false, next: false });
  const [moreBelow, setMoreBelow] = useState(false);
  const [fullImage, setFullImage] = useState<{ src: string; alt: string; width: number; height: number } | null>(null);
  // The keyboard handler below is bound once per open; refs let it see the
  // current lightbox state and gallery position without rebinding.
  const expandedRef = useRef(false);
  expandedRef.current = expanded;
  const stepRef = useRef<(dir: 1 | -1) => void>(() => {});
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  // Reset gallery slot when switching projects
  useEffect(() => {
    if (project) {
      setActiveIdx(0);
      setExpanded(false);
    }
  }, [project]);

  // Closing goes back in the history, so a second press before the project has
  // gone would leave the page behind it too.
  const close = useCallback(() => {
    const now = performance.now();
    const again = now - closedAt.current < 1000;
    closedAt.current = now;
    if (!again) onClose();
  }, [onClose]);

  // Keep the selected thumbnail in view when the strip scrolls.
  const centreThumb = (thumb: HTMLElement | undefined) => {
    const strip = thumbsRef.current;
    if (!thumb || !strip || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2, behavior: "smooth" });
  };
  useEffect(() => {
    centreThumb(thumbsRef.current?.children[activeIdx] as HTMLElement | undefined);
  }, [activeIdx]);

  // Screenshots and photos open at their own shape, filling the screen; read
  // the original from the stage's ImagePreview tile. Hand-built mockups have
  // no original and keep the 16:10 tile they were designed for.
  useLayoutEffect(() => {
    if (!expanded) return;
    const tile = stageRef.current?.querySelector<HTMLElement>("[data-full-src]");
    setFullImage(
      tile
        ? {
            src: tile.dataset.fullSrc!,
            alt: tile.dataset.fullAlt ?? "",
            width: Number(tile.dataset.fullWidth),
            height: Number(tile.dataset.fullHeight),
          }
        : null,
    );
  }, [expanded, activeIdx]);

  // Some mockups set their text in fixed sizes, so a bigger tile alone would
  // leave it small. Keep the stage's layout and enlarge it whole.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const stage = stageRef.current;
    if (!expanded || !frame || !stage) return;
    const art = frame.firstElementChild as HTMLElement;
    const fit = () => {
      if (!stage.clientWidth) return;
      const scale = frame.clientWidth / stage.clientWidth;
      art.style.width = `${stage.clientWidth}px`;
      art.style.transform = `scale(${scale})`;
      // Ask for pictures at the size they are now shown, not the stage's.
      art.querySelectorAll<HTMLImageElement>("img[srcset]").forEach((img) => {
        img.sizes = `${Math.ceil(img.offsetWidth * scale)}px`;
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [expanded, activeIdx, fullImage]);

  // Show the strip's arrows only while there are more thumbnails that way.
  useEffect(() => {
    const strip = thumbsRef.current;
    if (!strip) return;
    const update = () =>
      setThumbScroll({
        prev: strip.scrollLeft > 2,
        next: strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2,
      });
    update();
    strip.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(strip);
    return () => {
      strip.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [renderProject]);
  const scrollThumbs = (dir: 1 | -1) =>
    thumbsRef.current?.scrollBy({ left: dir * thumbsRef.current.clientWidth * 0.75, behavior: "smooth" });

  // Show the fade cue while the scrollable body has more content below.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const update = () => setMoreBelow(body.scrollHeight - body.scrollTop - body.clientHeight > 24);
    update();
    body.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(body);
    Array.from(body.children).forEach((child) => observer.observe(child));
    return () => {
      body.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [renderProject]);

  // Move focus into the full-size view when it opens, and back to the button
  // that opens it when it closes.
  const wasExpanded = useRef(false);
  useEffect(() => {
    if (expanded) lightboxRef.current?.querySelector<HTMLElement>("button")?.focus();
    else if (wasExpanded.current) expandBtnRef.current?.focus({ preventScroll: true });
    wasExpanded.current = expanded;
  }, [expanded]);

  // Mount/unmount + enter/exit transitions
  useEffect(() => {
    if (project) {
      setRenderProject(project);
      // Double RAF so the browser paints the collapsed state before we flip
      // `visible` — otherwise the opacity/transform transition has nothing to
      // animate from and the modal just snaps in.
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        if (inner) cancelAnimationFrame(inner);
      };
    }
    setVisible(false);
    const t = window.setTimeout(() => setRenderProject(null), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [project]);

  // Focus, scroll lock, escape, focus trap
  useEffect(() => {
    if (!renderProject || !visible) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), ENTER_MS);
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
        // Escape steps back one layer: full-size view first, then the modal.
        if (expandedRef.current) setExpanded(false);
        else close();
        return;
      }
      if (expandedRef.current && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        stepRef.current(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      const trap = expandedRef.current ? lightboxRef.current : dialogRef.current;
      if (e.key === "Tab" && trap) {
        const focusables = trap.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), iframe, video[controls], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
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
      previousFocus.current?.focus({ preventScroll: true });
    };
  }, [renderProject, visible, close]);

  if (!renderProject) return null;
  const Title = standalone ? "h1" : "h2";
  const active = renderProject.gallery[activeIdx] ?? renderProject.gallery[0];
  // The full-size view steps through still shots only; videos have their own
  // player controls.
  const stills = renderProject.gallery.flatMap((item, i) => (item.video ? [] : [i]));
  const stillPos = stills.indexOf(activeIdx);
  stepRef.current = (dir) => {
    if (stills.length < 2) return;
    setActiveIdx(stills[(stillPos + dir + stills.length) % stills.length]);
  };

  return (
    <div
      // Only a press that began and ended out here closes it, not a text
      // selection dragged past the edge. A drag between the two sends its click
      // here as well, so look at what is under the pointer.
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        const endedOutside = document.elementFromPoint(e.clientX, e.clientY) === e.currentTarget;
        if (pressedOutside.current && endedOutside) close();
      }}
      aria-hidden={!visible}
      className={cn(styles.overlay, standalone && styles.arriving)}
      style={{
        opacity: visible ? 1 : 0,
        transition: `opacity ${visible ? ENTER_MS : EXIT_MS}ms ${EASE}`,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        onClick={(e) => e.stopPropagation()}
        className={cn(styles.panel, standalone && styles.arrivingPanel)}
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0)" : "translateY(14px)",
          transition: `opacity ${visible ? ENTER_MS : EXIT_MS}ms ${EASE}, transform ${visible ? ENTER_MS : EXIT_MS}ms ${EASE}`,
        }}
      >
        <header className={styles.header}>
          <div className={styles.heading}>
            <Title
              id="project-modal-title"
              className={styles.title}
            >
              {renderProject.brand}
            </Title>
            {renderProject.subtitle && (
              <p className={styles.subtitle}>{renderProject.subtitle}</p>
            )}
            <div className={styles.meta}>
              {renderProject.category}
              {renderProject.tag ? (
                <span className={styles.tag}>
                  {renderProject.tag}
                </span>
              ) : null}
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={close}
            aria-label="Close project"
            className={styles.close}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </header>

        <div className={styles.body} ref={bodyRef}>
          <div className={styles.gallery}>
            <div className={styles.stage} key={active.id} ref={stageRef}>
              {active.video ? (
                active.video.src ? (
                  <VideoStage
                    src={active.video.src}
                    poster={active.video.poster}
                    title={active.alt}
                    fallbackYoutubeId={active.video.youtubeId}
                    loop={active.video.loop}
                    background={active.video.background}
                  />
                ) : (
                  <YouTubeStage
                    youtubeId={active.video.youtubeId!}
                    poster={active.video.poster}
                    title={`${renderProject.brand} demo`}
                  />
                )
              ) : (
                <>
                  <div className={styles.stageFrame} onClick={() => setExpanded(true)}>
                    {active.node}
                  </div>
                  <button
                    ref={expandBtnRef}
                    type="button"
                    onClick={() => setExpanded(true)}
                    aria-label={`View ${active.alt} full size`}
                    className={styles.expand}
                  >
                    <Maximize2 size={15} strokeWidth={1.6} />
                  </button>
                </>
              )}
            </div>
            {/* Thumbnail strip. Up to 4 shots fill the row; with more (e.g. a
               demo video pushed in front) it becomes a horizontal scroller so
               the first ~4 stay full-size and the rest peek to signal scroll. */}
            {renderProject.gallery.length > 1 && <div className={styles.thumbWrap}>
            {thumbScroll.prev && (
              <button
                type="button"
                aria-label="Scroll thumbnails back"
                className={cn(styles.thumbArrow, styles.thumbPrev)}
                onClick={() => scrollThumbs(-1)}
              >
                <ChevronLeft size={16} strokeWidth={1.8} />
              </button>
            )}
            <div
              ref={thumbsRef}
              className={cn(
                styles.thumbs,
                renderProject.gallery.length > 4
                  ? "flex overflow-x-auto [scrollbar-width:none]"
                  : "grid grid-cols-4",
              )}
            >
              {renderProject.gallery.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIdx(i)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) centreThumb(e.currentTarget);
                  }}
                  aria-label={`view ${item.alt}`}
                  aria-current={i === activeIdx ? "true" : undefined}
                  className={cn(
                    styles.thumbnail,
                    renderProject.gallery.length > 4
                      ? "shrink-0 basis-[calc((100%-24px)/4.4)]"
                      : "w-full",
                    i !== activeIdx && styles.unselected,
                  )}
                  style={{ transitionTimingFunction: EASE }}
                >
                  {item.video ? (
                    // Video slot: poster image + a small glass play badge so the
                    // thumbnail reads as "video" rather than a static shot.
                    <>
                      <Image
                        src={item.video.poster}
                        alt=""
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                      <span aria-hidden="true" className="absolute inset-0 bg-black/15" />
                      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                        <span
                          className="flex h-6 w-6 items-center justify-center border border-white/45 bg-white/20 backdrop-blur-sm"
                          style={{ WebkitBackdropFilter: "blur(4px)" }}
                        >
                          <span
                            className="ml-[2px] block h-0 w-0"
                            style={{
                              borderStyle: "solid",
                              borderWidth: "4px 0 4px 7px",
                              borderColor: "transparent transparent transparent #fff",
                            }}
                          />
                        </span>
                      </span>
                    </>
                  ) : (
                    /* Scaled-down preview filling the thumbnail. The inner
                       wrapper is 5x the thumbnail size and then scaled to 20%,
                       so the preview renders at near-natural fidelity (text,
                       borders, mockups stay crisp) while visually fitting the
                       thumbnail. pointer-events disabled so the button still
                       captures clicks. */
                    <div
                      aria-hidden="true"
                      className={cn(styles.thumbScale, "pointer-events-none absolute left-0 top-0 origin-top-left")}
                      style={{
                        width: "500%",
                        height: "500%",
                        transform: "scale(0.2)",
                      }}
                    >
                      {item.node}
                    </div>
                  )}
                  <span className="absolute bottom-1.5 left-1.5 z-10 inline-flex bg-black/55 px-1.5 py-0.5 text-[0.55rem] uppercase tracking-[0.22em] font-light text-white/85 backdrop-blur-sm">
                    {item.id}
                  </span>
                </button>
              ))}
            </div>
            {thumbScroll.next && (
              <button
                type="button"
                aria-label="Scroll thumbnails forward"
                className={cn(styles.thumbArrow, styles.thumbNext)}
                onClick={() => scrollThumbs(1)}
              >
                <ChevronRight size={16} strokeWidth={1.8} />
              </button>
            )}
            </div>}
          </div>

          <div className={styles.writeup}>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
              {renderProject.liveUrl ? (
                [
                  { href: renderProject.liveUrl, label: renderProject.liveLabel ?? renderProject.liveUrl },
                  ...(renderProject.moreLiveLinks ?? []),
                ].map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("group", styles.liveLink)}
                  >
                    {link.label}
                    <ArrowUpRight
                      size={16}
                      strokeWidth={1.5}
                      className="transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:-translate-y-0.5"
                    />
                  </a>
                ))
              ) : (
                <span className={styles.tag}>
                  not live yet
                </span>
              )}

              {renderProject.legalLinks && renderProject.legalLinks.length > 0 && (
                <ul className={styles.legalLinks}>
                  {renderProject.legalLinks.map((link) => {
                    const isExternal = /^https?:\/\//.test(link.href);
                    const className = styles.legalLink;
                    // Always a real anchor — never next/link. The modal lives in
                    // the @modal parallel slot, and a soft navigation to an
                    // internal legal page (e.g. /volleytube/privacy) doesn't match
                    // the slot, so Next keeps the modal mounted on top of the doc.
                    // A full navigation leaves the modal context and renders the
                    // page on its own.
                    return (
                      <li key={link.href}>
                        <a
                          href={link.href}
                          {...(isExternal
                            ? { target: "_blank", rel: "noopener noreferrer" }
                            : {})}
                          className={className}
                        >
                          {link.label}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className={styles.description}>
              {(renderProject.detail && renderProject.detail.length > 0
                ? renderProject.detail
                : [renderProject.description]
              ).map((block, i) =>
                typeof block === "string" ? (
                  <p key={i}>{block}</p>
                ) : (
                  <h3 key={i} className={styles.detailHeading}>{block.heading}</h3>
                ),
              )}
            </div>
          </div>
        </div>
        <div className={styles.moreFade} data-visible={moreBelow} aria-hidden="true">
          <ChevronDown size={18} strokeWidth={1.5} />
        </div>
      </div>
      {expanded && !active.video && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${active.alt}, full size`}
          className={styles.lightbox}
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(false);
          }}
        >
          {fullImage ? (
            <Image
              key={fullImage.src}
              src={fullImage.src}
              alt={fullImage.alt}
              width={fullImage.width}
              height={fullImage.height}
              sizes="100vw"
              className={styles.lightboxImage}
              // Set from the original's own size. Left to the browser, it comes out
              // too small when the original is smaller than the file asked for.
              style={{ width: `min(100%, ${fullImage.width}px, calc((100dvh - 128px) * ${fullImage.width / fullImage.height}))` }}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <div ref={frameRef} className={styles.lightboxFrame} onClick={(e) => e.stopPropagation()}>
              <div className={styles.lightboxArt}>{active.node}</div>
            </div>
          )}
          <button
            type="button"
            aria-label="Close full size view"
            className={cn(styles.lightboxButton, styles.lightboxClose)}
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(false);
            }}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
          {stills.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                className={cn(styles.lightboxButton, styles.lightboxPrev)}
                onClick={(e) => {
                  e.stopPropagation();
                  stepRef.current(-1);
                }}
              >
                <ChevronLeft size={20} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                aria-label="Next image"
                className={cn(styles.lightboxButton, styles.lightboxNext)}
                onClick={(e) => {
                  e.stopPropagation();
                  stepRef.current(1);
                }}
              >
                <ChevronRight size={20} strokeWidth={1.5} />
              </button>
              <span className={styles.lightboxCount} aria-live="polite">
                {stillPos + 1} / {stills.length}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
