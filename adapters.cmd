@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
if not exist ".venv\Scripts\python.exe" (
  echo Run install.cmd in a fresh offline folder first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -B dot\gateway.py adapters
set "result=%errorlevel%"
pause
exit /b %result%
