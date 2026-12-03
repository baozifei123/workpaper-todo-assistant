@echo off
chcp 65001 >nul
cd /d "%~dp0tauri-app"
set "CARGO_TARGET_DIR=E:\code\.tauri-target-cache"
if not exist node_modules call pnpm install
call pnpm run tauri:dev
