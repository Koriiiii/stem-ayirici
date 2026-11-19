"""Download the Demucs weights into ./models so they ship inside the installer (offline use).

TORCH_HOME is pointed at ./models → files land in models/hub/checkpoints/.
"""
import os
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
models = root / "models"
models.mkdir(exist_ok=True)
os.environ["TORCH_HOME"] = str(models)
sys.path.insert(0, str(root / "backend"))

from demucs.pretrained import get_model  # noqa: E402

name = os.getenv("DEMUCS_MODEL", "htdemucs_6s")
model = get_model(name)
print(f"OK: {name} sources={model.sources}")
for f in sorted((models / "hub" / "checkpoints").glob("*")):
    print(f"  {f.name}  {f.stat().st_size / 1e6:.1f} MB")
