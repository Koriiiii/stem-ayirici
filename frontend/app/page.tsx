"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioWaveform } from "lucide-react";
import Dropzone from "@/components/Dropzone";
import Mixer from "@/components/Mixer";
import ProcessingView, { type Phase } from "@/components/ProcessingView";
import { fetchStem, getJob, uploadFile, type JobStatus } from "@/lib/api";
import type { StemId } from "@/lib/audioEngine";

type View =
  | { kind: "idle"; error?: string }
  | { kind: "busy"; phase: Phase; progress: number; stage?: string; device?: string }
  | { kind: "ready"; stems: Partial<Record<StemId, ArrayBuffer>> };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Home() {
  const [view, setView] = useState<View>({ kind: "idle" });
  const [filename, setFilename] = useState("");
  const startedAt = useRef(Date.now());
  const runId = useRef(0); // invalidates in-flight runs when the user resets

  useEffect(() => () => void runId.current++, []);

  const handleFile = useCallback(async (file: File) => {
    const id = ++runId.current;
    const alive = () => runId.current === id;
    setFilename(file.name);
    startedAt.current = Date.now();

    try {
      setView({ kind: "busy", phase: "uploading", progress: 0 });
      const jobId = await uploadFile(file, (f) => alive() && setView({ kind: "busy", phase: "uploading", progress: f }));

      // Poll the backend until separation is finished.
      let job: JobStatus;
      for (;;) {
        job = await getJob(jobId);
        if (!alive()) return;
        if (job.status === "error") throw new Error(job.error ?? "Bilinmeyen hata");
        if (job.status === "done") break;
        setView({ kind: "busy", phase: "processing", progress: job.progress, stage: job.stage, device: job.device });
        await sleep(700);
      }

      // Download the 4 stems.
      setView({ kind: "busy", phase: "loading", progress: 0 });
      const entries = Object.entries(job.stems!) as [StemId, string][];
      let done = 0;
      const buffers = await Promise.all(
        entries.map(async ([name, path]) => {
          const buf = await fetchStem(path);
          done++;
          if (alive()) setView({ kind: "busy", phase: "loading", progress: done / entries.length });
          return [name, buf] as const;
        }),
      );
      if (!alive()) return;
      setView({ kind: "ready", stems: Object.fromEntries(buffers) as Partial<Record<StemId, ArrayBuffer>> });
    } catch (e) {
      if (alive()) setView({ kind: "idle", error: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  const reset = useCallback(() => {
    runId.current++;
    setView({ kind: "idle" });
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-8 md:px-8">
      <header className="mb-10 flex items-center gap-3">
        <div className="rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 p-2.5 shadow-lg shadow-violet-500/30">
          <AudioWaveform className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">AI Stem Splitter &amp; Mixer</h1>
          <p className="text-xs text-gray-500">Demucs · htdemucs_6s · Web Audio</p>
        </div>
      </header>

      {view.kind === "idle" && (
        <div className="pt-8">
          <h2 className="mb-2 text-center text-3xl font-bold text-white md:text-4xl">Şarkıyı kanallarına ayır</h2>
          <p className="mb-10 text-center text-gray-400">
            Vokal, davul, bas, gitar, piyano ve diğerlerini ayır; gerçek zamanlı miksle ve indir.
          </p>
          <Dropzone onFile={handleFile} error={view.error} />
        </div>
      )}

      {view.kind === "busy" && (
        <div className="pt-16">
          <ProcessingView
            filename={filename}
            phase={view.phase}
            progress={view.progress}
            stage={view.stage}
            device={view.device}
            startedAt={startedAt.current}
          />
        </div>
      )}

      {view.kind === "ready" && <Mixer filename={filename} stems={view.stems} onReset={reset} />}
    </main>
  );
}
