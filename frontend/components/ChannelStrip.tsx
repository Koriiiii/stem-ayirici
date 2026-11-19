"use client";

import { memo } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { MixerTrack } from "@/hooks/useMixer";
import { STEM_META } from "@/lib/stems";
import Waveform from "./Waveform";

interface Props {
  track: MixerTrack;
  duration: number;
  anySolo: boolean;
  subscribePosition: (fn: (t: number) => void) => () => void;
  onSeek: (t: number) => void;
  onVolume: (v: number) => void;
  onMute: (m: boolean) => void;
  onSolo: (s: boolean) => void;
}

function ChannelStrip({ track, duration, anySolo, subscribePosition, onSeek, onVolume, onMute, onSolo }: Props) {
  const meta = STEM_META[track.id];
  const audible = !track.muted && (!anySolo || track.solo);
  const pct = Math.round(track.volume * 100);

  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border border-studio-600 bg-studio-800/80 p-4 shadow-lg md:flex-row md:items-center"
      style={{ borderLeft: `4px solid ${meta.color}` }}
    >
      {/* Label + M/S */}
      <div className="flex w-full items-center justify-between gap-3 md:w-44 md:flex-col md:items-start">
        <div>
          <p className="text-base font-bold tracking-wide" style={{ color: meta.color }}>
            {meta.label}
          </p>
          <p className="text-xs text-gray-500">{meta.hint}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onMute(!track.muted)}
            aria-pressed={track.muted}
            title="Mute (Sesi kapat)"
            className={`h-9 w-9 rounded-lg border text-sm font-bold transition ${
              track.muted
                ? "border-red-400 bg-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.6)]"
                : "border-studio-500 bg-studio-700 text-gray-300 hover:bg-studio-600"
            }`}
          >
            M
          </button>
          <button
            onClick={() => onSolo(!track.solo)}
            aria-pressed={track.solo}
            title="Solo (Sadece bu kanalı dinle)"
            className={`h-9 w-9 rounded-lg border text-sm font-bold transition ${
              track.solo
                ? "border-yellow-300 bg-yellow-400 text-black shadow-[0_0_12px_rgba(250,204,21,0.6)]"
                : "border-studio-500 bg-studio-700 text-gray-300 hover:bg-studio-600"
            }`}
          >
            S
          </button>
        </div>
      </div>

      {/* Waveform */}
      <div className="min-w-0 flex-1">
        <Waveform
          peaks={track.peaks}
          color={meta.color}
          duration={duration}
          active={audible}
          subscribePosition={subscribePosition}
          onSeek={onSeek}
        />
      </div>

      {/* Volume */}
      <div className="flex w-full items-center gap-3 md:w-56">
        <button
          onClick={() => onVolume(track.volume === 0 ? 1 : 0)}
          className="text-gray-400 hover:text-white"
          aria-label="Sesi sıfırla / aç"
        >
          {track.volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          disabled={false}
          aria-label={`${meta.label} ses seviyesi`}
          onChange={(e) => onVolume(Number(e.target.value) / 100)}
          className="fader w-full"
          style={{ ["--fader-color" as string]: meta.color, ["--fill" as string]: `${pct}%` }}
        />
        <span className="w-10 text-right font-mono text-sm tabular-nums text-gray-300">{pct}%</span>
      </div>
    </div>
  );
}

export default memo(ChannelStrip);
