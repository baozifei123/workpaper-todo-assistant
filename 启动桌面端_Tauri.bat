@echo off
chcp 65001 >nul
cd /d "%~dp0tauri-app"
set "CARGO_TARGET_DIR=E:\code\.tauri-target-cache"
if not exist node_modules call pnpm install
call pnpm run tauri:dev
if errorlevel 1 (
  echo.
  echo [启动失败] 请查看上方报错信息；若提示端口 1422 被占用，请先从右下角系统托盘彻底退出已运行的底稿未完成助手。
  pause
)
