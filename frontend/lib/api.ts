import type { StemId } from "./audioEngine";

// Empty = same origin (the desktop app serves UI + API from one local server).
// For `npm run dev`, set NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 in .env.local.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export type JobStage = "queued" | "decoding" | "loading_model" | "separating" | "saving" | "done";

export interface JobStatus {
  job_id: string;
  filename: string;
  status: "queued" | "processing" | "done" | "error";
  stage: JobStage;
  progress: number; // 0..1
  device: string;
  error: string | null;
  stems: Partial<Record<StemId, string>> | null;
}

/** Upload with progress (fetch cannot report upload progress, XHR can). */
export function uploadFile(file: File, onProgress: (frac: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/api/jobs`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new Error("Sunucuya bağlanılamadı. Backend çalışıyor mu?"));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(body.job_id);
        else reject(new Error(body.detail ?? `Yükleme hatası (${xhr.status})`));
      } catch {
        reject(new Error(`Beklenmeyen sunucu yanıtı (${xhr.status})`));
      }
    };
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export async function getJob(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_URL}/api/jobs/${jobId}`, { cache: "no-store" });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail ?? `Durum alınamadı (${res.status})`);
  return res.json();
}

export async function fetchStem(path: string): Promise<ArrayBuffer> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Stem indirilemedi (${res.status})`);
  return res.arrayBuffer();
}

export async function wavToMp3(wav: Blob): Promise<Blob> {
  const form = new FormData();
  form.append("file", wav, "mix.wav");
  const res = await fetch(`${API_URL}/api/convert/mp3`, { method: "POST", body: form });
  if (!res.ok) throw new Error("MP3 dönüştürme başarısız (backend gerekli).");
  return res.blob();
}
