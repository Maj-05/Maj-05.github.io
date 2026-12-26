@echo off
cd /d "%~dp0"
".venv\Scripts\python.exe" -B dot\gateway.py panel --sample
pause
