@echo off
setlocal
cd /d "%~dp0"
if not exist frontend\dist\index.html goto setup
if not exist .venv\Scripts\python.exe goto setup
set "YOLO_CONFIG_DIR=%CD%\data"
if not defined NO_BROWSER start "" /b .venv\Scripts\python.exe scripts\open_app.py
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
exit /b %errorlevel%
:setup
echo Run setup.bat first
exit /b 1
