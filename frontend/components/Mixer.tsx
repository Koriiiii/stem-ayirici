"use client";

import { RotateCcw } from "lucide-react";
import type { StemId } from "@/lib/audioEngine";
import { useMixer } from "@/hooks/useMixer";
import ChannelStrip from "./ChannelStrip";
import ExportButton from "./ExportButton";
import Transport from "./Transport";

interface Props {
  filename: string;
  stems: Partial<Record<StemId, ArrayBuffer>>;
  onReset: () => void;
}

export default function Mixer({ filename, stems, onReset }: Props) {
  const m = useMixer(stems);
  const anySolo = m.tracks.some((t) => t.solo);
  const baseName = filename.replace(/\.[^.]+$/, "");

  if (!m.ready) {
    return <p className="text-center text-gray-400">Kanallar çözümleniyor…</p>;
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-gray-500">Şu an miksleniyor</p>
          <h2 className="truncate text-xl font-semibold text-white">{filename}</h2>
        </div>
        <button
          onClick={onReset}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-studio-500 px-4 py-2 text-sm text-gray-300 hover:bg-studio-700"
        >
          <RotateCcw className="h-4 w-4" /> Yeni şarkı
        </button>
      </div>

      <Transport
        playing={m.playing}
        duration={m.duration}
        masterVolume={m.masterVolume}
        subscribePosition={m.subscribePosition}
        onTogglePlay={m.togglePlay}
        onStop={m.stop}
        onSeek={m.seek}
        onMasterVolume={m.setMasterVolume}
        getPosition={m.getPosition}
      />

      <div className="space-y-3">
        {m.tracks.map((t) => (
          <ChannelStrip
            key={t.id}
            track={t}
            duration={m.duration}
            anySolo={anySolo}
            subscribePosition={m.subscribePosition}
            onSeek={m.seek}
            onVolume={(v) => m.setVolume(t.id, v)}
            onMute={(x) => m.setMute(t.id, x)}
            onSolo={(x) => m.setSolo(t.id, x)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-studio-600 bg-studio-900/80 p-4">
        <p className="max-w-md text-sm text-gray-400">
          Mevcut ayarlarınla (ses seviyeleri, mute, solo) tek dosyalık bir miks oluştur — örn. vokali kapatıp
          karaoke versiyonu indir.
        </p>
        <ExportButton renderMix={m.renderMix} baseName={baseName} />
      </div>
    </div>
  );
}
