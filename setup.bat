@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>&1 || (echo Install 64-bit Python 3.12 and add to PATH & exit /b 1)
where node >nul 2>&1 || (echo Install Node.js with npm & exit /b 1)
where npm >nul 2>&1 || (echo npm missing & exit /b 1)
if not exist data mkdir data
if not exist models mkdir models
if not exist evaluation mkdir evaluation
if not exist .venv\Scripts\python.exe python -m venv .venv
set "PY=.venv\Scripts\python.exe"
%PY% -m pip install -r requirements.txt || goto failed
%PY% scripts\assets.py data || goto failed
if not exist data\listings.csv goto train
if not exist evaluation\results.json goto train
if exist models\price.joblib goto web
:train
%PY% -m ml.train || goto failed
:web
call npm --prefix frontend ci --no-audit --no-fund || goto failed
call npm --prefix frontend run build || goto failed
echo Optional local YOLO model. See README for terms.
%PY% -m pip install -r vision.txt || goto optional
%PY% scripts\assets.py vision || goto optional
echo Ready. Run start.bat
exit /b 0
:optional
echo Valuation is ready. Vision unavailable. See README and retry setup.bat.
exit /b 0
:failed
echo Setup failed. Check internet, Python 3.12 and the preceding error.
exit /b 1
