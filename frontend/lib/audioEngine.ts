/**
 * MixerEngine – Web Audio API multitrack engine.
 *
 * Synchronisation strategy
 * ------------------------
 * Every stem is decoded into an AudioBuffer at the AudioContext sample rate and
 * played through its own AudioBufferSourceNode → GainNode → master GainNode.
 * All sources are started with the *same* `when` timestamp on the audio clock
 * (`ctx.currentTime + lookahead`) and the same buffer offset, so the audio
 * thread starts them in the same render quantum (sample-accurate, no drift
 * between tracks). The playback position is derived from the audio clock
 * (`ctx.currentTime - startedAt`) rather than from JS timers.
 *
 * Pause / seek stop the sources and re-create them (AudioBufferSourceNodes are
 * one-shot), again with a shared start time.
 */

export type StemId = "vocals" | "drums" | "bass" | "guitar" | "piano" | "other";

export interface TrackState {
  id: StemId;
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
}

interface Track extends TrackState {
  buffer: AudioBuffer;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
}

const START_LOOKAHEAD = 0.06; // seconds; gives the scheduler time to start all nodes together
const GAIN_SMOOTHING = 0.012; // time constant for click-free gain changes

export class MixerEngine {
  private ctx: AudioContext;
  private master: GainNode;
  private tracks = new Map<StemId, Track>();
  private masterVolume = 1;

  private playing = false;
  private startedAt = 0; // ctx time corresponding to position 0 of the timeline
  private pausedAt = 0; // position (s) when not playing
  private _duration = 0;

  constructor() {
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor({ latencyHint: "interactive" });
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
  }

  get sampleRate() {
    return this.ctx.sampleRate;
  }
  get duration() {
    return this._duration;
  }
  get isPlaying() {
    return this.playing;
  }

  /** Decode raw (wav) bytes using the context's sample rate. */
  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.ctx.decodeAudioData(data);
  }

  addTrack(id: StemId, buffer: AudioBuffer) {
    const gain = this.ctx.createGain();
    gain.connect(this.master);
    this.tracks.set(id, { id, buffer, gain, source: null, volume: 1, muted: false, solo: false });
    this._duration = Math.max(this._duration, buffer.duration);
    this.applyGains(true);
  }

  getBuffer(id: StemId) {
    return this.tracks.get(id)?.buffer;
  }

  // ---------------------------------------------------------------- mixing

  setVolume(id: StemId, volume: number) {
    const t = this.tracks.get(id);
    if (!t) return;
    t.volume = clamp01(volume);
    this.applyGains();
  }

  setMute(id: StemId, muted: boolean) {
    const t = this.tracks.get(id);
    if (!t) return;
    t.muted = muted;
    this.applyGains();
  }

  setSolo(id: StemId, solo: boolean) {
    const t = this.tracks.get(id);
    if (!t) return;
    t.solo = solo;
    this.applyGains();
  }

  setMasterVolume(v: number) {
    this.masterVolume = clamp01(v);
    this.master.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, GAIN_SMOOTHING);
  }

  /** Effective linear gain of a track, honouring mute / solo semantics. */
  private effectiveGain(t: TrackState, anySolo: boolean): number {
    if (t.muted) return 0;
    if (anySolo && !t.solo) return 0;
    return t.volume;
  }

  private anySolo() {
    for (const t of this.tracks.values()) if (t.solo) return true;
    return false;
  }

  private applyGains(immediate = false) {
    const anySolo = this.anySolo();
    const now = this.ctx.currentTime;
    for (const t of this.tracks.values()) {
      const g = this.effectiveGain(t, anySolo);
      if (immediate) {
        t.gain.gain.cancelScheduledValues(now);
        t.gain.gain.setValueAtTime(g, now);
      } else {
        t.gain.gain.setTargetAtTime(g, now, GAIN_SMOOTHING);
      }
    }
  }

  // ------------------------------------------------------------- transport

  /** Current playback position in seconds (derived from the audio clock). */
  getPosition(): number {
    if (!this.playing) return this.pausedAt;
    const pos = this.ctx.currentTime - this.startedAt;
    return Math.min(Math.max(pos, 0), this._duration);
  }

  /** Call regularly (rAF). Stops transport at the end of the material. */
  tick(): boolean {
    if (this.playing && this.ctx.currentTime - this.startedAt >= this._duration) {
      this.stopSources();
      this.playing = false;
      this.pausedAt = 0;
      return true; // reached the end
    }
    return false;
  }

  async play() {
    if (this.playing || this.tracks.size === 0) return;
    if (this.ctx.state !== "running") await this.ctx.resume();
    if (this.pausedAt >= this._duration) this.pausedAt = 0;
    this.startSources(this.pausedAt);
    this.playing = true;
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.getPosition();
    this.stopSources();
    this.playing = false;
  }

  seek(seconds: number) {
    const target = Math.min(Math.max(seconds, 0), this._duration);
    if (this.playing) {
      this.stopSources();
      this.startSources(target);
    } else {
      this.pausedAt = target;
    }
  }

  stop() {
    this.stopSources();
    this.playing = false;
    this.pausedAt = 0;
  }

  /** Start every track at the same audio-clock time and the same offset. */
  private startSources(offset: number) {
    const when = this.ctx.currentTime + START_LOOKAHEAD;
    for (const t of this.tracks.values()) {
      const src = this.ctx.createBufferSource();
      src.buffer = t.buffer;
      src.connect(t.gain);
      src.start(when, offset);
      t.source = src;
    }
    this.startedAt = when - offset;
  }

  private stopSources() {
    for (const t of this.tracks.values()) {
      if (t.source) {
        try {
          t.source.stop();
        } catch {
          /* already stopped */
        }
        t.source.disconnect();
        t.source = null;
      }
    }
  }

  // ---------------------------------------------------------------- export

  /**
   * Render the current mix (volumes / mute / solo / master) offline,
   * faster than real-time, and return the resulting AudioBuffer.
   */
  async renderMix(): Promise<AudioBuffer> {
    const length = Math.ceil(this._duration * this.ctx.sampleRate);
    const off = new OfflineAudioContext(2, length, this.ctx.sampleRate);
    const master = off.createGain();
    master.gain.value = this.masterVolume;
    master.connect(off.destination);

    const anySolo = this.anySolo();
    for (const t of this.tracks.values()) {
      const g = this.effectiveGain(t, anySolo);
      if (g === 0) continue; // silent tracks add nothing
      const gain = off.createGain();
      gain.gain.value = g;
      gain.connect(master);
      const src = off.createBufferSource();
      src.buffer = t.buffer;
      src.connect(gain);
      src.start(0);
    }
    return off.startRendering();
  }

  async dispose() {
    this.stop();
    this.tracks.clear();
    await this.ctx.close();
  }
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}
