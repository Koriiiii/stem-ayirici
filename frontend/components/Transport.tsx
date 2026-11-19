"use client";

import { useEffect, useRef } from "react";
import { Pause, Play, Rewind, FastForward, Square, Volume2 } from "lucide-react";
import { formatTime } from "@/lib/stems";

interface Props {
  playing: boolean;
  duration: number;
  masterVolume: number;
  subscribePosition: (fn: (t: number) => void) => () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onSeek: (t: number) => void;
  onMasterVolume: (v: number) => void;
  getPosition: () => number;
}

export default function Transport({
  playing, duration, masterVolume, subscribePosition, onTogglePlay, onStop, onSeek, onMasterVolume, getPosition,
}: Props) {
  const timeRef = useRef<HTMLSpanElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const scrubbing = useRef(false);

  useEffect(
    () =>
      subscribePosition((t) => {
        if (timeRef.current) timeRef.current.textContent = formatTime(t);
        if (rangeRef.current && !scrubbing.current && duration > 0) {
          const v = (t / duration) * 1000;
          rangeRef.current.value = String(v);
          rangeRef.current.style.setProperty("--fill", `${v / 10}%`);
        }
      }),
    [subscribePosition, duration],
  );

  // Space bar toggles playback.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.code === "Space" && tag !== "INPUT" && tag !== "BUTTON") {
        e.preventDefault();
        onTogglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onTogglePlay]);

  const skip = (d: number) => onSeek(Math.min(duration, Math.max(0, getPosition() + d)));
  const mv = Math.round(masterVolume * 100);

  return (
    <div className="sticky top-0 z-10 rounded-2xl border border-studio-600 bg-studio-900/95 p-4 shadow-xl backdrop-blur">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <button onClick={() => skip(-5)} className="rounded-full p-2 text-gray-300 hover:bg-studio-700" title="5 sn geri">
            <Rewind className="h-5 w-5" />
          </button>
          <button
            onClick={onTogglePlay}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-500 text-white shadow-[0_0_24px_rgba(139,92,246,0.55)] transition hover:bg-violet-400 active:scale-95"
            aria-label={playing ? "Duraklat" : "Oynat"}
          >
            {playing ? <Pause className="h-7 w-7" /> : <Play className="ml-1 h-7 w-7" />}
          </button>
          <button onClick={onStop} className="rounded-full p-2 text-gray-300 hover:bg-studio-700" title="Durdur">
            <Square className="h-5 w-5" />
          </button>
          <button onClick={() => skip(5)} className="rounded-full p-2 text-gray-300 hover:bg-studio-700" title="5 sn ileri">
            <FastForward className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-w-[260px] flex-1 items-center gap-3">
          <span ref={timeRef} className="w-20 font-mono text-sm tabular-nums text-violet-300">0:00.00</span>
          <input
            ref={rangeRef}
            type="range"
            min={0}
            max={1000}
            step={1}
            defaultValue={0}
            aria-label="Zaman çizelgesi"
            className="fader w-full"
            style={{ ["--fader-color" as string]: "#8b5cf6", ["--fill" as string]: "0%" }}
            onPointerDown={() => (scrubbing.current = true)}
            onPointerUp={() => (scrubbing.current = false)}
            onChange={(e) => {
              const v = Number(e.target.value);
              e.currentTarget.style.setProperty("--fill", `${v / 10}%`);
              onSeek((v / 1000) * duration);
            }}
          />
          <span className="w-20 text-right font-mono text-sm tabular-nums text-gray-500">{formatTime(duration)}</span>
        </div>

        <div className="flex items-center gap-2">
          <Volume2 className="h-5 w-5 text-gray-400" />
          <input
            type="range"
            min={0}
            max={100}
            value={mv}
            aria-label="Master ses"
            onChange={(e) => onMasterVolume(Number(e.target.value) / 100)}
            className="fader w-24"
            style={{ ["--fader-color" as string]: "#e5e7eb", ["--fill" as string]: `${mv}%` }}
          />
          <span className="w-9 text-right font-mono text-xs text-gray-400">{mv}%</span>
        </div>
      </div>
    </div>
  );
}
