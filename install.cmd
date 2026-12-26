@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
py -3 -I -B -c "import venv, ensurepip, sqlite3" >nul 2>&1
if errorlevel 1 (
  python -I -B install.py
) else (
  py -3 -I -B install.py
)
if errorlevel 1 (
  echo Install failed. Check Python 3.10+, venv, ensurepip and the offline kit.
  pause
  exit /b 1
)
pause
exit /b 0
