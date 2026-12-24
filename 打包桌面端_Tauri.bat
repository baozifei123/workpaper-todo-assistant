@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
if not defined WPT_PYTHON_EXE if exist ".venv\Scripts\python.exe" set "WPT_PYTHON_EXE=%CD%\.venv\Scripts\python.exe"
if not defined WPT_PYTHON_EXE set "WPT_PYTHON_EXE=python"
"%WPT_PYTHON_EXE%" -X utf8 -c "import comtypes, fastapi, uvicorn, openpyxl" || goto failed
cd tauri-app || goto failed
if not defined CARGO_TARGET_DIR set "CARGO_TARGET_DIR=%CD%\src-tauri\target"
for %%I in ("%CARGO_TARGET_DIR%") do set "CARGO_TARGET_DIR=%%~fI"
call pnpm install --frozen-lockfile || goto failed
"%WPT_PYTHON_EXE%" -X utf8 scripts\build_sidecar.py || goto failed
call pnpm run tauri:build || goto failed
"%WPT_PYTHON_EXE%" -X utf8 scripts\release.py || goto failed
if not defined CI pause
exit /b 0
:failed
echo [失败] 请检查上方错误信息，按 README 安装依赖或设置 WPT_PYTHON_EXE。
if not defined CI pause
exit /b 1
