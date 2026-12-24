@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if not defined WPT_PYTHON_EXE if exist ".venv\Scripts\python.exe" set "WPT_PYTHON_EXE=%CD%\.venv\Scripts\python.exe"
if not defined WPT_PYTHON_EXE set "WPT_PYTHON_EXE=python"
"%WPT_PYTHON_EXE%" -X utf8 tools\non_elevated_com_test.py
