@echo off
chcp 65001 >nul
cd /d "%~dp0tauri-app"
set "CARGO_TARGET_DIR=E:\code\.tauri-target-cache"
set "PY_EXE=C:\ProgramData\anaconda3\python.exe"
if not exist "%PY_EXE%" set "PY_EXE=python"
if not exist node_modules call pnpm install
"%PY_EXE%" scripts\build_sidecar.py || exit /b 1
call pnpm run tauri:build || exit /b 1
echo.
echo [完成] 安装包位于: E:\code\.tauri-target-cache\release\bundle\nsis\
pause
