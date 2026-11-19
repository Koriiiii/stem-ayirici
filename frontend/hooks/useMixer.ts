"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MixerEngine, type StemId, type TrackState } from "@/lib/audioEngine";
import { computePeaks } from "@/lib/peaks";

export const STEM_ORDER: StemId[] = ["vocals", "drums", "bass", "guitar", "piano", "other"];

export interface MixerTrack extends TrackState {
  peaks: Float32Array;
}

/** React wrapper around MixerEngine. Position is kept in a ref-friendly store to avoid 60fps re-renders of the whole tree. */
export function useMixer(stemBuffers: Partial<Record<StemId, ArrayBuffer>> | null) {
  const engineRef = useRef<MixerEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [tracks, setTracks] = useState<MixerTrack[]>([]);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [masterVolume, setMasterVolumeState] = useState(1);

  // Position is published via subscribers (rAF loop) instead of React state.
  const listeners = useRef(new Set<(t: number) => void>());
  const subscribePosition = useCallback((fn: (t: number) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  // Build engine when raw stems are available.
  useEffect(() => {
    if (!stemBuffers) return;
    let cancelled = false;
    const engine = new MixerEngine();
    engineRef.current = engine;

    (async () => {
      const decoded = await Promise.all(
        STEM_ORDER.filter((id) => stemBuffers[id]).map(
          async (id) => [id, await engine.decode(stemBuffers[id]!.slice(0))] as const,
        ),
      );
      if (cancelled) return;
      const list: MixerTrack[] = [];
      for (const [id, buf] of decoded) {
        engine.addTrack(id, buf);
        list.push({ id, volume: 1, muted: false, solo: false, peaks: computePeaks(buf) });
      }
      setTracks(list);
      setDuration(engine.duration);
      setReady(true);
    })().catch((e) => console.error("Stem decode failed", e));

    return () => {
      cancelled = true;
      engineRef.current = null;
      setReady(false);
      setPlaying(false);
      void engine.dispose();
    };
  }, [stemBuffers]);

  // rAF loop: publish position, detect end of track.
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const loop = () => {
      const e = engineRef.current;
      if (e) {
        if (e.tick()) setPlaying(false);
        const t = e.getPosition();
        listeners.current.forEach((fn) => fn(t));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  const patchTrack = (id: StemId, patch: Partial<TrackState>) =>
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const togglePlay = useCallback(async () => {
    const e = engineRef.current;
    if (!e) return;
    if (e.isPlaying) {
      e.pause();
      setPlaying(false);
    } else {
      await e.play();
      setPlaying(true);
    }
  }, []);

  const getPosition = useCallback(() => engineRef.current?.getPosition() ?? 0, []);
  const seek = useCallback((t: number) => engineRef.current?.seek(t), []);
  const stop = useCallback(() => {
    engineRef.current?.stop();
    setPlaying(false);
  }, []);

  const setVolume = useCallback((id: StemId, v: number) => {
    engineRef.current?.setVolume(id, v);
    patchTrack(id, { volume: v });
  }, []);
  const setMute = useCallback((id: StemId, m: boolean) => {
    engineRef.current?.setMute(id, m);
    patchTrack(id, { muted: m });
  }, []);
  const setSolo = useCallback((id: StemId, s: boolean) => {
    engineRef.current?.setSolo(id, s);
    patchTrack(id, { solo: s });
  }, []);
  const setMasterVolume = useCallback((v: number) => {
    engineRef.current?.setMasterVolume(v);
    setMasterVolumeState(v);
  }, []);

  const renderMix = useCallback(async () => {
    if (!engineRef.current) throw new Error("Engine hazır değil");
    return engineRef.current.renderMix();
  }, []);

  return {
    ready, tracks, playing, duration, masterVolume,
    togglePlay, seek, stop, getPosition, setVolume, setMute, setSolo, setMasterVolume,
    subscribePosition, renderMix,
  };
}
