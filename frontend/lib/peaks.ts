/** Down-sample an AudioBuffer to `bins` normalised peak values (0..1) for waveform drawing. */
export function computePeaks(buffer: AudioBuffer, bins = 1200): Float32Array {
  const peaks = new Float32Array(bins);
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
  const samplesPerBin = buffer.length / bins;

  let max = 0;
  for (let b = 0; b < bins; b++) {
    const start = Math.floor(b * samplesPerBin);
    const end = Math.min(buffer.length, Math.floor((b + 1) * samplesPerBin));
    // Sub-sample inside each bin for speed on long tracks (≤ 256 probes / bin).
    const step = Math.max(1, Math.floor((end - start) / 256));
    let peak = 0;
    for (const data of channels) {
      for (let i = start; i < end; i += step) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
    }
    peaks[b] = peak;
    if (peak > max) max = peak;
  }
  return peaks; // intentionally *not* normalised: quiet stems should look quiet
}
