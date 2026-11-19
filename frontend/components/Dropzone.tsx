"use client";

import { useCallback, useRef, useState } from "react";
import { AudioLines, FileAudio, UploadCloud } from "lucide-react";

const ACCEPT = ".mp3,.wav,.flac,audio/mpeg,audio/wav,audio/x-wav,audio/flac";
const EXT_OK = /\.(mp3|wav|flac)$/i;

export default function Dropzone({ onFile, error }: { onFile: (f: File) => void; error?: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handle = useCallback(
    (file?: File) => {
      if (!file) return;
      if (!EXT_OK.test(file.name)) {
        setLocalError("Yalnızca MP3, WAV veya FLAC dosyaları desteklenir.");
        return;
      }
      setLocalError(null);
      onFile(file);
    },
    [onFile],
  );

  const shownError = localError ?? error;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          handle(e.dataTransfer.files?.[0]);
        }}
        className={`group relative flex cursor-pointer flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl border-2 border-dashed px-8 py-20 text-center transition-all duration-200 ${
          over
            ? "scale-[1.02] border-violet-400 bg-violet-500/10 shadow-[0_0_60px_-10px_rgba(139,92,246,0.5)]"
            : "border-studio-500 bg-studio-900/70 hover:border-violet-500/70 hover:bg-studio-800/70"
        }`}
      >
        {/* decorative equaliser */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-20 items-end justify-center gap-1 opacity-20">
          {Array.from({ length: 40 }).map((_, i) => (
            <span
              key={i}
              className="w-1.5 origin-bottom rounded-t bg-violet-400 animate-eq"
              style={{
                height: `${30 + ((i * 37) % 70)}%`,
                animationDelay: `${(i % 9) * 0.12}s`,
                animationDuration: `${0.9 + (i % 5) * 0.25}s`,
                animationPlayState: over ? "running" : "paused",
              }}
            />
          ))}
        </div>

        <div className="relative rounded-2xl bg-violet-500/15 p-5 text-violet-300 ring-1 ring-violet-400/30">
          {over ? <FileAudio className="h-10 w-10" /> : <UploadCloud className="h-10 w-10" />}
        </div>
        <div className="relative space-y-2">
          <p className="text-xl font-semibold text-white">Şarkını buraya sürükle &amp; bırak</p>
          <p className="text-sm text-gray-400">
            veya <span className="text-violet-300 underline underline-offset-4">dosya seç</span> · MP3, WAV, FLAC
          </p>
        </div>
        <div className="relative flex items-center gap-2 text-xs text-gray-500">
          <AudioLines className="h-4 w-4" />
          Yapay zeka şarkıyı Vokal · Davul · Bas · Gitar · Piyano · Diğer olarak ayıracak
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            handle(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {shownError && (
        <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {shownError}
        </p>
      )}
    </div>
  );
}
