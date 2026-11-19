"""FastAPI application: upload → Demucs separation → stem delivery."""
from __future__ import annotations

import hashlib
import tempfile
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config, jobs
from .audio_io import AudioDecodeError, wav_to_mp3
from .separator import separator


@asynccontextmanager
async def lifespan(_: FastAPI):
    config.JOBS_DIR.mkdir(parents=True, exist_ok=True)
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    threading.Thread(target=jobs.cleanup_loop, daemon=True).start()
    # Warm up the model in the background so the first job starts quickly.
    threading.Thread(target=separator.load, daemon=True).start()
    yield


app = FastAPI(title="AI Stem Splitter API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _save_upload(file: UploadFile, dst: Path, limit_mb: int) -> str:
    """Stream the upload to disk; returns its sha256 hex digest."""
    limit = limit_mb * 1024 * 1024
    size = 0
    sha = hashlib.sha256()
    with dst.open("wb") as fh:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                fh.close()
                dst.unlink(missing_ok=True)
                raise HTTPException(413, f"Dosya {limit_mb} MB sınırını aşıyor.")
            sha.update(chunk)
            fh.write(chunk)
    return sha.hexdigest()


@app.get("/api/health")
def health():
    return {"status": "ok", "device": separator.device, "model": config.MODEL_NAME}


@app.post("/api/jobs", status_code=202)
async def create_job(file: UploadFile = File(...)):
    name = file.filename or "audio"
    ext = Path(name).suffix.lower()
    if ext not in config.ALLOWED_EXTENSIONS:
        raise HTTPException(415, "Desteklenen formatlar: MP3, WAV, FLAC.")
    job = jobs.create_job(name)
    src = job.dir / f"upload{ext}"
    try:
        digest = await _save_upload(file, src, config.MAX_UPLOAD_MB)
    except HTTPException:
        jobs._jobs.pop(job.id, None)
        raise
    jobs.submit(job, src, digest)
    return {"job_id": job.id}


@app.get("/api/jobs/{job_id}")
def job_status(job_id: str):
    job = jobs.get_job(job_id)
    if not job:
        raise HTTPException(404, "İş bulunamadı (süresi dolmuş olabilir).")
    body = {
        "job_id": job.id,
        "filename": job.filename,
        "status": job.status,
        "stage": job.stage,
        "progress": job.progress,
        "device": separator.device,
        "error": job.error,
        "stems": None,
    }
    if job.status == "done":
        body["stems"] = {
            name: f"/api/jobs/{job.id}/stems/{name}.wav"
            for name in config.STEM_ORDER if name in job.stems
        }
    return body


@app.get("/api/jobs/{job_id}/stems/{stem}.wav")
def get_stem(job_id: str, stem: str):
    job = jobs.get_job(job_id)
    if not job or job.status != "done" or stem not in job.stems:
        raise HTTPException(404, "Stem bulunamadı.")
    return FileResponse(job.stems[stem], media_type="audio/wav", filename=f"{stem}.wav")


@app.post("/api/convert/mp3")
async def convert_mp3(background: BackgroundTasks, file: UploadFile = File(...)):
    """Encode an uploaded WAV (the rendered mix) to 320 kbps MP3."""
    tmp = Path(tempfile.mkdtemp(prefix="mix_"))
    src, dst = tmp / "mix.wav", tmp / "mix.mp3"
    await _save_upload(file, src, 300)
    try:
        wav_to_mp3(src, dst)
    except AudioDecodeError as exc:
        raise HTTPException(500, str(exc))

    def _cleanup():
        for p in tmp.iterdir():
            p.unlink(missing_ok=True)
        tmp.rmdir()

    background.add_task(_cleanup)
    return FileResponse(dst, media_type="audio/mpeg", filename="mix.mp3", background=background)


# --- Web UI (desktop app / single-process mode) ------------------------------
# Registered last so the /api routes above always win.
if config.STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True), name="ui")
