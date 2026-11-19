"use client";

import { useEffect, useRef } from "react";

interface Props {
  peaks: Float32Array;
  color: string;
  duration: number;
  active: boolean; // false when the channel is muted / not soloed → dimmed
  subscribePosition: (fn: (t: number) => void) => () => void;
  onSeek: (t: number) => void;
}

/**
 * Two stacked canvases: a dim "unplayed" waveform and a bright "played" one that is
 * revealed with clip-path as the playhead moves. The playhead is updated imperatively
 * (no React re-render per frame).
 */
export default function Waveform({ peaks, color, duration, active, subscribePosition, onSeek }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const playedRef = useRef<HTMLCanvasElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // Draw (and redraw on resize).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      for (const [canvas, alpha] of [
        [baseRef.current, 0.35],
        [playedRef.current, 1],
      ] as const) {
        if (!canvas) continue;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        const ctx = canvas.getContext("2d")!;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;

        const barW = 2;
        const gap = 1;
        const n = Math.floor(w / (barW + gap));
        const mid = h / 2;
        for (let i = 0; i < n; i++) {
          // peak for this bar = max over its slice of the precomputed peaks
          const s = Math.floor((i / n) * peaks.length);
          const e = Math.max(s + 1, Math.floor(((i + 1) / n) * peaks.length));
          let p = 0;
          for (let k = s; k < e; k++) if (peaks[k] > p) p = peaks[k];
          const bh = Math.max(1, Math.pow(p, 0.7) * (h - 4));
          ctx.fillRect(i * (barW + gap), mid - bh / 2, barW, bh);
        }
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [peaks, color]);

  // Playhead.
  useEffect(() => {
    return subscribePosition((t) => {
      const frac = duration > 0 ? Math.min(1, t / duration) : 0;
      if (playedRef.current) playedRef.current.style.clipPath = `inset(0 ${(1 - frac) * 100}% 0 0)`;
      if (headRef.current) headRef.current.style.left = `${frac * 100}%`;
    });
  }, [subscribePosition, duration]);

  const seekFromEvent = (clientX: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(frac * duration);
  };

  return (
    <div
      ref={wrapRef}
      className={`relative h-20 w-full cursor-pointer touch-none select-none overflow-hidden rounded-lg bg-studio-950 ring-1 ring-studio-600 transition-opacity duration-200 ${
        active ? "opacity-100" : "opacity-40"
      }`}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e.clientX);
      }}
      onPointerMove={(e) => draggingRef.current && seekFromEvent(e.clientX)}
      onPointerUp={() => (draggingRef.current = false)}
      onPointerCancel={() => (draggingRef.current = false)}
    >
      <canvas ref={baseRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={playedRef} className="absolute inset-0 h-full w-full" style={{ clipPath: "inset(0 100% 0 0)" }} />
      <div ref={headRef} className="absolute inset-y-0 w-px bg-white/90 shadow-[0_0_6px_rgba(255,255,255,0.8)]" style={{ left: 0 }} />
    </div>
  );
}
