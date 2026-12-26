@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
set "runtime=.venv\Scripts\python.exe"
if not exist "%runtime%" (
  echo Missing local Python environment. Extract the offline kit and run install.cmd.
  goto failed
)
"%runtime%" -I -B -c "import sys, sqlite3, websockets; sys.exit(0 if sys.version_info >= (3,10) and websockets.__version__ == '16.0' else 1)"
if errorlevel 1 (
  echo Check Python 3.10+, SQLite and websockets 16.0 in the local environment.
  goto failed
)
"%runtime%" -B dot\link_sdk.py dot\sample.link.json
if errorlevel 1 goto failed
"%runtime%" -B dot\gateway.py demo
if errorlevel 1 goto failed
echo Offline checks passed. No login or live gateway was started.
pause
exit /b 0
:failed
echo Offline checks failed. Keep existing data and retry in a fresh folder.
pause
exit /b 1
