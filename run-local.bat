@echo off
rem Starts CivicWatch on this computer.
rem
rem   run-local.bat        uses the real online database from .env. What you
rem                        change here is changed for everyone.
rem   run-local.bat demo   uses its own database with example data in .local.
rem                        Nothing talks to Supabase. Delete .local to start again.
setlocal
cd /d "%~dp0"

if not exist .venv\Scripts\python.exe (
  echo Setting up Python. This happens once.
  py -3 -m venv .venv || exit /b 1
  .venv\Scripts\python -m pip install -r requirements.txt || exit /b 1
)
if not exist node_modules (
  call npm install || exit /b 1
)

if /i "%~1"=="demo" goto demo
if not exist .env (
  echo There is no .env file, so the example data is used.
  goto demo
)
rem The online server updates the database itself when new code goes live.
rem Doing it from here first would stop the older online code from starting.
set "NIR_ENV_FILE=.env"
set "DEBUG=false"
goto start

:demo
if not exist .local mkdir .local
set "NIR_ENV_FILE=tools\local\local.env"
.venv\Scripts\python -m alembic upgrade head || exit /b 1
.venv\Scripts\python tools\local\seed_demo.py || exit /b 1

:start
rem 0.0.0.0 lets a phone on the same Wi-Fi reach the API.
start "CivicWatch API" .venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
echo.
echo   Website: http://localhost:5180
echo   API:     http://localhost:8000/docs
echo.
call npm run dev -- --port 5180
