"""Entry point used by the desktop app (and by PyInstaller): starts the API on localhost."""
from __future__ import annotations

import argparse
import multiprocessing
import sys


def main() -> None:
    parser = argparse.ArgumentParser(description="Stem Ayırıcı backend")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()

    import uvicorn

    from app.main import app

    uvicorn.run(app, host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    multiprocessing.freeze_support()
    sys.exit(main())
