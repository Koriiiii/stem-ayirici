"""In-memory job registry + background worker."""
from __future__ import annotations

import logging
import os
import shutil
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Optional

from . import config
from .audio_io import AudioDecodeError, decode_to_wav
from .separator import separator

log = logging.getLogger("stems.jobs")

# One worker: Demucs is memory hungry, jobs are processed sequentially.
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="demucs")


@dataclass
class Job:
    id: str
    filename: str
    dir: Path
    status: str = "queued"  # queued | processing | done | error
    stage: str = "queued"
    progress: float = 0.0
    error: Optional[str] = None
    stems: Dict[str, Path] = field(default_factory=dict)
    created: float = field(default_factory=time.time)


_jobs: Dict[str, Job] = {}
_lock = threading.Lock()


def create_job(filename: str) -> Job:
    job_id = uuid.uuid4().hex
    job = Job(id=job_id, filename=filename, dir=config.JOBS_DIR / job_id)
    job.dir.mkdir(parents=True, exist_ok=True)
    with _lock:
        _jobs[job_id] = job
    return job


def get_job(job_id: str) -> Optional[Job]:
    return _jobs.get(job_id)


def _cache_path(digest: str) -> Path:
    return config.CACHE_DIR / f"{digest[:20]}_{config.MODEL_NAME}_o{config.OVERLAP}_s{config.SHIFTS}"


def _cached_stems(digest: str) -> Dict[str, Path]:
    d = _cache_path(digest)
    stems = {n: d / f"{n}.wav" for n in config.STEM_ORDER if (d / f"{n}.wav").exists()}
    return stems if len(stems) >= 4 else {}


def _store_in_cache(digest: str, stems: Dict[str, Path]) -> Dict[str, Path]:
    """Move finished stems into the cache (LRU, bounded) and return their new paths."""
    dst = _cache_path(digest)
    shutil.rmtree(dst, ignore_errors=True)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.mkdir()
    moved = {name: Path(shutil.move(str(p), str(dst / p.name))) for name, p in stems.items()}
    entries = sorted((p for p in config.CACHE_DIR.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime)
    for old in entries[: max(0, len(entries) - config.CACHE_MAX_ITEMS)]:
        shutil.rmtree(old, ignore_errors=True)
    return moved


def submit(job: Job, source: Path, digest: str) -> None:
    hit = _cached_stems(digest)
    if hit:  # same file + model was separated before → instant result
        os.utime(_cache_path(digest))  # mark as recently used
        source.unlink(missing_ok=True)
        job.stems = hit
        job.status, job.stage, job.progress = "done", "done", 1.0
        return
    _executor.submit(_process, job, source, digest)


def _process(job: Job, source: Path, digest: str) -> None:
    def set_progress(frac: float, stage: str) -> None:
        job.stage = stage
        # 0-8% decode, 8-96% inference, 96-100% save
        job.progress = round(0.08 + 0.88 * frac, 4) if stage != "saving" else 0.97

    try:
        job.status = "processing"
        job.stage, job.progress = "decoding", 0.02
        wav = job.dir / "input.wav"
        decode_to_wav(source, wav)
        source.unlink(missing_ok=True)

        stems = separator.separate(wav, job.dir / "stems", set_progress)
        wav.unlink(missing_ok=True)
        job.stems = _store_in_cache(digest, stems)
        job.status, job.stage, job.progress = "done", "done", 1.0
    except AudioDecodeError as exc:
        job.status, job.error = "error", f"Dosya çözümlenemedi: {exc}"
    except Exception as exc:  # noqa: BLE001
        log.exception("Job %s failed", job.id)
        job.status, job.error = "error", f"Ayrıştırma başarısız: {exc}"


def cleanup_loop() -> None:
    """Delete finished jobs after TTL (runs in a daemon thread)."""
    while True:
        time.sleep(300)
        now = time.time()
        with _lock:
            old = [j for j in _jobs.values()
                   if now - j.created > config.JOB_TTL_SECONDS and j.status in ("done", "error")]
            for j in old:
                _jobs.pop(j.id, None)
        for j in old:
            shutil.rmtree(j.dir, ignore_errors=True)
