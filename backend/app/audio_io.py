"""Audio decoding / encoding helpers (ffmpeg is bundled through imageio-ffmpeg)."""
from __future__ import annotations

import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


class AudioDecodeError(RuntimeError):
    pass


def decode_to_wav(src: Path, dst: Path, sample_rate: int = 44100, channels: int = 2) -> None:
    """Decode any supported input (MP3/WAV/FLAC…) to a normalised PCM WAV."""
    cmd = [
        FFMPEG, "-y", "-v", "error", "-i", str(src),
        "-vn", "-ac", str(channels), "-ar", str(sample_rate),
        "-c:a", "pcm_f32le", str(dst),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not dst.exists():
        raise AudioDecodeError(proc.stderr.strip() or "ffmpeg could not decode the file")


def read_wav(path: Path) -> tuple[np.ndarray, int]:
    """Return (channels, samples) float32 array and sample rate."""
    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    return data.T.copy(), sr


def write_wav(path: Path, audio: np.ndarray, sample_rate: int) -> None:
    """Write a (channels, samples) float array as 16-bit PCM WAV."""
    sf.write(str(path), np.clip(audio.T, -1.0, 1.0), sample_rate, subtype="PCM_16")


def wav_to_mp3(src: Path, dst: Path, bitrate: str = "320k") -> None:
    cmd = [FFMPEG, "-y", "-v", "error", "-i", str(src), "-vn",
           "-codec:a", "libmp3lame", "-b:a", bitrate, str(dst)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not dst.exists():
        raise AudioDecodeError(proc.stderr.strip() or "mp3 encoding failed")
