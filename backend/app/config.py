"""Central configuration (override with environment variables)."""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Must be set *before* torch is imported so unsupported MPS ops fall back to CPU.
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")

FROZEN = getattr(sys, "frozen", False)  # True inside the PyInstaller build
BASE_DIR = Path(sys.executable).resolve().parent if FROZEN else Path(__file__).resolve().parent.parent
# Static web UI (Next.js export). The desktop shell passes STEM_STATIC_DIR; in dev it is frontend/out.
STATIC_DIR = Path(os.getenv("STEM_STATIC_DIR", BASE_DIR.parent / "frontend" / "out"))
DATA_DIR = Path(os.getenv("STEM_DATA_DIR", BASE_DIR / "data"))
JOBS_DIR = DATA_DIR / "jobs"
CACHE_DIR = DATA_DIR / "cache"  # finished stems keyed by file hash → re-uploads are instant
CACHE_MAX_ITEMS = int(os.getenv("CACHE_MAX_ITEMS", "5"))

MODEL_NAME = os.getenv("DEMUCS_MODEL", "htdemucs_6s")  # 6 stems: vocals, drums, bass, guitar, piano, other
# Use "htdemucs" for the classic 4-stem split (guitar/piano stay inside "other").
DEVICE_OVERRIDE = os.getenv("DEMUCS_DEVICE")  # "cuda" | "mps" | "cpu" | None (auto)
SHIFTS = int(os.getenv("DEMUCS_SHIFTS", "1"))  # >1 = better quality, slower
OVERLAP = float(os.getenv("DEMUCS_OVERLAP", "0.25"))  # Demucs default; lower = faster but lower quality

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "100"))
JOB_TTL_SECONDS = int(os.getenv("JOB_TTL_SECONDS", str(60 * 60 * 2)))  # cleanup after 2h
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".flac"}

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001"
    ).split(",")
    if o.strip()
]

# Display order of the stems in the mixer.
STEM_ORDER = ["vocals", "drums", "bass", "guitar", "piano", "other"]
