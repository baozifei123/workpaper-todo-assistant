"""Collect the NSIS installer and the matching standalone application."""
import hashlib
import json
import os
from pathlib import Path
import shutil
from zipfile import ZipFile, ZIP_DEFLATED

APP = Path(__file__).resolve().parents[1]
TAURI = APP / "src-tauri"
OUTPUT = APP.parent / "release"


def main():
    config = json.loads((TAURI / "tauri.conf.json").read_text("utf-8"))
    name = config["productName"]
    version = config["version"]
    build = Path(os.environ.get("CARGO_TARGET_DIR", TAURI / "target")) / "release"
    installer = build / "bundle" / "nsis" / f"{name}_{version}_x64-setup.exe"
    engine = TAURI / "resources" / "sidecar"
    if not (engine / "wpt-sidecar.exe").is_file():
        raise FileNotFoundError("未找到内置引擎，请先打包 sidecar")
    OUTPUT.mkdir(exist_ok=True)
    setup = OUTPUT / installer.name
    shutil.copy2(installer, setup)
    portable = OUTPUT / f"{name}_{version}_x64-portable.zip"
    with ZipFile(portable, "w", compression=ZIP_DEFLATED) as archive:
        archive.write(build / "workpaper-todo-desktop.exe", f"{name}/{name}.exe")
        for file in engine.rglob("*"):
            if file.is_file():
                archive.write(file, f"{name}/sidecar/{file.relative_to(engine).as_posix()}")
    with (OUTPUT / "SHA256SUMS.txt").open("w", encoding="utf-8") as sums:
        for file in (setup, portable):
            with file.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            print(digest, file.name, sep="  ", file=sums)
            print(f"{file} ({file.stat().st_size:,} 字节)")


if __name__ == "__main__":
    main()
