export const STEM_META = {
  vocals: { label: "Vocals", hint: "Vokal", color: "#f472b6" },
  drums: { label: "Drums", hint: "Davul", color: "#fbbf24" },
  bass: { label: "Bass", hint: "Bas", color: "#34d399" },
  guitar: { label: "Guitar", hint: "Gitar", color: "#fb923c" },
  piano: { label: "Piano", hint: "Piyano / Klavye", color: "#a78bfa" },
  other: { label: "Other", hint: "Diğer enstrümanlar", color: "#60a5fa" },
} as const;

export function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${s.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
}
