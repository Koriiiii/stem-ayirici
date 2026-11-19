"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { encodeWav } from "@/lib/wav";
import { wavToMp3 } from "@/lib/api";

interface Props {
  renderMix: () => Promise<AudioBuffer>;
  baseName: string;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function ExportButton({ renderMix, baseName }: Props) {
  const [busy, setBusy] = useState<null | "wav" | "mp3">(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (fmt: "wav" | "mp3") => {
    setBusy(fmt);
    setError(null);
    try {
      const buffer = await renderMix(); // offline render of current volume/mute/solo state
      const wav = encodeWav(buffer);
      download(fmt === "wav" ? wav : await wavToMp3(wav), `${baseName} - mix.${fmt}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dışa aktarma başarısız");
    } finally {
      setBusy(null);
    }
  };

  const btn =
    "flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60";

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-3">
        <button
          onClick={() => run("wav")}
          disabled={!!busy}
          className={`${btn} bg-violet-500 text-white hover:bg-violet-400`}
        >
          {busy === "wav" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Export Mix (WAV)
        </button>
        <button
          onClick={() => run("mp3")}
          disabled={!!busy}
          className={`${btn} border border-studio-500 bg-studio-700 text-gray-200 hover:bg-studio-600`}
        >
          {busy === "mp3" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          MP3
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
