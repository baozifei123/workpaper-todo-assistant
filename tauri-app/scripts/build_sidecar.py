"""Build PyInstaller sidecar for WorkpaperTodo (底稿未完成助手) into src-tauri/resources/sidecar."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESOURCES_SIDECAR = ROOT / "tauri-app" / "src-tauri" / "resources" / "sidecar"
WORK_DIR = ROOT / "tauri-app" / ".pyinstaller-work"


def resolve_python() -> str:
    anaconda = Path(r"C:\ProgramData\anaconda3\python.exe")
    return str(anaconda) if anaconda.exists() else sys.executable


def main() -> int:
    py = resolve_python()
    entry = ROOT / "workpaper_todo" / "sidecar_api.py"
    if WORK_DIR.exists():
        shutil.rmtree(WORK_DIR, ignore_errors=True)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    dist_dir = WORK_DIR / "dist"

    excludes = [
        "PyQt5", "PyQt6", "PySide2", "PySide6", "qtpy",
        "tkinter", "_tkinter", "IPython", "jupyter", "notebook",
        "matplotlib", "scipy", "pandas", "numpy", "zmq",
        "torch", "tensorflow", "sklearn", "cv2", "streamlit", "nicegui", "playwright",
        "duckdb", "pyarrow", "pytest",
    ]
    exclude_args: list[str] = []
    for mod in excludes:
        exclude_args.extend(["--exclude-module", mod])

    cmd = [
        py, "-m", "PyInstaller",
        "--noconfirm", "--clean", "--onedir", "--console",
        "--name", "wpt-sidecar",
        "--distpath", str(dist_dir),
        "--workpath", str(WORK_DIR / "build"),
        "--specpath", str(WORK_DIR),
        "--paths", str(ROOT),
        "--hidden-import", "uvicorn.logging",
        "--hidden-import", "uvicorn.loops.auto",
        "--hidden-import", "uvicorn.protocols.http.auto",
        "--hidden-import", "uvicorn.lifespan.on",
        "--hidden-import", "comtypes",
        "--hidden-import", "comtypes.client",
        "--collect-submodules", "workpaper_todo",
        *exclude_args,
        str(entry),
    ]
    subprocess.run(cmd, cwd=str(ROOT), check=True)
    built = dist_dir / "wpt-sidecar"
    if RESOURCES_SIDECAR.exists():
        shutil.rmtree(RESOURCES_SIDECAR)
    shutil.copytree(built, RESOURCES_SIDECAR)
    print(f"[build_sidecar] Sidecar copied to {RESOURCES_SIDECAR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
