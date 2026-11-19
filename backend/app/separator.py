"""Demucs (htdemucs) wrapper with hardware acceleration and progress reporting."""
from __future__ import annotations

import logging
import math
import threading
from pathlib import Path
from typing import Callable, Dict, Optional

from . import config  # noqa: F401  (sets env vars before torch import)

import numpy as np
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model

from .audio_io import read_wav, write_wav

log = logging.getLogger("stems.separator")

ProgressCb = Callable[[float, str], None]  # (0..1, stage message)


def pick_device() -> str:
    if config.DEVICE_OVERRIDE:
        return config.DEVICE_OVERRIDE
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


class StemSeparator:
    """Lazily loads the model once and serialises inference (one job at a time)."""

    def __init__(self) -> None:
        self._model = None
        self._lock = threading.Lock()
        self.device = pick_device()

    # -- model -------------------------------------------------------------
    def load(self) -> None:
        if self._model is None:
            log.info("Loading Demucs model '%s' (device=%s)…", config.MODEL_NAME, self.device)
            self._model = get_model(config.MODEL_NAME)
            self._model.eval()

    @property
    def sources(self) -> list[str]:
        self.load()
        return list(self._model.sources)

    # -- inference ---------------------------------------------------------
    def _run(self, wav: torch.Tensor, device: str, progress: ProgressCb) -> torch.Tensor:
        model = self._model
        sub_models = model.models if hasattr(model, "models") else [model]

        # Demucs 4.0.1 has no progress callback → count forward passes with hooks.
        segment = int(model.samplerate * sub_models[0].segment)
        stride = int((1 - config.OVERLAP) * segment)
        per_pass = math.ceil(wav.shape[-1] / stride)
        total = max(1, per_pass * max(1, config.SHIFTS) * len(sub_models))
        done = {"n": 0}

        def hook(_m, _i, _o):
            done["n"] += 1
            progress(min(done["n"] / total, 1.0), "separating")

        handles = [m.register_forward_hook(hook) for m in sub_models]
        try:
            with torch.no_grad():
                out = apply_model(
                    model, wav[None], device=device,
                    shifts=config.SHIFTS, split=True, overlap=config.OVERLAP,
                    progress=False, num_workers=0,
                )[0]
        finally:
            for h in handles:
                h.remove()
        return out.cpu()

    def separate(self, wav_path: Path, out_dir: Path, progress: ProgressCb) -> Dict[str, Path]:
        """Split `wav_path` (44.1 kHz stereo WAV) into stems saved in `out_dir`."""
        with self._lock:
            progress(0.0, "loading_model")
            self.load()
            model = self._model

            audio, sr = read_wav(wav_path)
            if sr != model.samplerate:
                raise RuntimeError(f"Unexpected sample rate {sr}")
            wav = torch.from_numpy(audio)
            if wav.shape[0] == 1:
                wav = wav.repeat(2, 1)

            # Same normalisation the official demucs CLI applies.
            ref = wav.mean(0)
            mean, std = ref.mean(), ref.std() + 1e-8
            wav = (wav - mean) / std

            try:
                out = self._run(wav, self.device, progress)
            except Exception as exc:  # accelerator failure → retry on CPU
                if self.device == "cpu":
                    raise
                log.warning("Inference on %s failed (%s). Falling back to CPU.", self.device, exc)
                self.device = "cpu"
                self._model.to("cpu")
                out = self._run(wav, "cpu", progress)

            out = out * std + mean
            out_dir.mkdir(parents=True, exist_ok=True)
            result: Dict[str, Path] = {}
            progress(1.0, "saving")
            for name, stem in zip(model.sources, out):
                path = out_dir / f"{name}.wav"
                write_wav(path, stem.numpy().astype(np.float32), model.samplerate)
                result[name] = path
            return result


separator = StemSeparator()
