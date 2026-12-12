#!/usr/bin/env python3
"""Cross-environment launcher for studio-voiceover.

Selects the Python interpreter from VOICEOVER_PYTHON, the local Breeze-TTS
virtualenv (~/.local/share/breeze-tts/.venv/bin/python), or the active
interpreter, injects tools/voiceover/src onto PYTHONPATH, and runs `voiceover`.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path


def resolve_python() -> str:
    env_py = os.environ.get("VOICEOVER_PYTHON")
    if env_py:
        return env_py

    breeze_venv = Path.home() / ".local" / "share" / "breeze-tts" / ".venv" / "bin" / "python"
    if breeze_venv.exists():
        return str(breeze_venv)

    local_venv = Path(__file__).resolve().parent / ".venv" / "bin" / "python"
    if local_venv.exists():
        return str(local_venv)

    return sys.executable


def main() -> int:
    root = Path(__file__).resolve().parent
    src_dir = str(root / "src")
    python_bin = resolve_python()

    env = os.environ.copy()
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = f"{src_dir}{os.pathsep}{existing_pp}" if existing_pp else src_dir

    args = sys.argv[1:]
    if args and args[0] == "--":
        args = args[1:]
    cmd = [python_bin, "-m", "voiceover", *args]
    # The caller's timeout and termination signals must reach the MLX worker.
    os.execvpe(python_bin, cmd, env)


if __name__ == "__main__":
    raise SystemExit(main())
