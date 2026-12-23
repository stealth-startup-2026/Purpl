"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface GrainOverlayProps {
  className?: string;
}

/**
 * Animated noise overlay (port of reactbits.dev/animations/noise).
 * Defaults to a fixed full-viewport canvas; pass `className` to scope it
 * to a contained surface (e.g. inside a modal panel).
 */
export function GrainOverlay({ className }: GrainOverlayProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const size = 1024;
    const patternAlpha = 8;
    const patternRefreshInterval = 3;

    const resize = () => {
      canvas.width = size;
      canvas.height = size;
      // resizing clears the canvas; repaint the current tile straight away
      if (tiles.length) ctx.drawImage(tiles[tileIndex % tiles.length], 0, 0);
    };

    // Four noise tiles are baked once (one per refresh until there are
    // four) and then cycled with drawImage, so no per-pixel JS runs per frame.
    const tiles: HTMLCanvasElement[] = [];
    const bakeTile = () => {
      const tile = document.createElement("canvas");
      tile.width = size;
      tile.height = size;
      const tctx = tile.getContext("2d");
      if (!tctx) return null;
      const imageData = tctx.createImageData(size, size);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() * 255;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = patternAlpha;
      }
      tctx.putImageData(imageData, 0, 0);
      return tile;
    };
    let tileIndex = 0;
    const drawGrain = () => {
      if (tiles.length < 4) {
        const t = bakeTile();
        if (t) tiles.push(t);
      }
      const tile = tiles[tileIndex++ % tiles.length];
      if (!tile) return;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(tile, 0, 0);
    };

    let frame = 0;
    let raf = 0;
    const loop = () => {
      // the build-history stage sets this while it runs; a still grain at
      // alpha 8 looks the same and frees the main thread for the stage
      if (document.documentElement.dataset.proof !== "1" && frame % patternRefreshInterval === 0) drawGrain();
      frame++;
      raf = window.requestAnimationFrame(loop);
    };

    window.addEventListener("resize", resize);
    resize();
    loop();

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn(
        "pointer-events-none",
        className ?? "fixed inset-0 w-screen h-screen z-[1]",
      )}
      style={{ imageRendering: "pixelated" }}
    />
  );
}
