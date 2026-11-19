import { useEffect, useState } from "react";
import { Cpu, Loader2 } from "lucide-react";
import { STEM_META } from "@/lib/stems";

export type Phase = "uploading" | "processing" | "loading";

const STAGE_TEXT: Record<string, string> = {
  queued: "Sıraya alındı…",
  decoding: "Ses dosyası çözümleniyor…",
  loading_model: "Yapay zeka modeli yükleniyor (ilk seferde indirilebilir)…",
  separating: "Yapay zeka kanalları ayrıştırıyor…",
  saving: "Kanallar kaydediliyor…",
  done: "Tamamlandı",
};

interface Props {
  filename: string;
  phase: Phase;
  progress: number; // 0..1
  stage?: string;
  device?: string;
  startedAt: number; // ms timestamp when processing began
}

function fmt(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return s >= 60 ? `${Math.floor(s / 60)} dk ${s % 60} sn` : `${s} sn`;
}

export default function ProcessingView({ filename, phase, progress, stage, device, startedAt }: Props) {
  const pct = Math.round(progress * 100);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const elapsed = (now - startedAt) / 1000;
  // Remaining time is only meaningful while separating (progress is roughly linear there).
  const eta = phase === "processing" && stage === "separating" && progress > 0.2 ? (elapsed * (1 - progress)) / progress : null;
  const title =
    phase === "uploading"
      ? "Dosya yükleniyor"
      : phase === "loading"
        ? "Kanallar mikser için hazırlanıyor"
        : (STAGE_TEXT[stage ?? "queued"] ?? "İşleniyor…");

  return (
    <div className="mx-auto w-full max-w-2xl rounded-3xl border border-studio-600 bg-studio-900/80 p-10 shadow-2xl">
      <div className="mb-6 flex items-center gap-4">
        <div className="rounded-xl bg-violet-500/15 p-3 text-violet-300">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm text-gray-400">{filename}</p>
          <p className="text-lg font-semibold text-white">{title}</p>
        </div>
        <span className="ml-auto font-mono text-2xl tabular-nums text-violet-300">{pct}%</span>
      </div>

      <div className="relative h-3 overflow-hidden rounded-full bg-studio-700">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-400 transition-[width] duration-500"
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
        <div className="absolute inset-y-0 left-0 w-1/4 animate-sweep bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      </div>

      <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
        {(Object.keys(STEM_META) as (keyof typeof STEM_META)[]).map((id, i, all) => {
          const lit = pct >= (100 / all.length) * (i + 1);
          const { label, color } = STEM_META[id];
          return (
            <div
              key={id}
              className="rounded-lg border border-studio-600 bg-studio-800 py-2 text-gray-400 transition-colors"
              style={{ borderColor: lit ? color : undefined, color: lit ? color : undefined }}
            >
              {label}
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-gray-500">
        Geçen süre: <span className="font-mono text-gray-300">{fmt(elapsed)}</span>
        {eta !== null && (
          <>
            {" "}· Tahmini kalan: <span className="font-mono text-gray-300">~{fmt(eta)}</span>
          </>
        )}
      </p>

      {device && phase === "processing" && (
        <p className="mt-6 flex items-center gap-2 text-xs text-gray-500">
          <Cpu className="h-3.5 w-3.5" />
          İşlemci: <span className="font-mono uppercase text-gray-300">{device}</span>
          {device === "cpu" && " · CPU üzerinde birkaç dakika sürebilir"}
        </p>
      )}
    </div>
  );
}
