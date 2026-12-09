@echo off
REM Starts DG Album locally: backend on :8000, frontend on :3000.
REM Needs: your local PostgreSQL running (DATABASE_URL in backend\.env), Python, Node.

cd /d "%~dp0"

REM Use "python" if it is on PATH, otherwise the Windows "py" launcher
set PY=python
where python >nul 2>nul || set PY=py
where %PY% >nul 2>nul || (
  echo Python was not found. Install Python 3.12 from python.org and tick "Add python.exe to PATH".
  pause
  exit /b 1
)

echo.
echo [1/3] Updating the database (adds client links + categories)...
cd backend
%PY% -m alembic upgrade head
if errorlevel 1 (
  echo.
  echo Database update failed. Is PostgreSQL running and is DATABASE_URL in backend\.env correct?
  pause
  exit /b 1
)

echo.
echo [2/3] Starting backend on http://localhost:8000 ...
start "DG Album backend" cmd /k %PY% -m uvicorn app.main:app --reload --port 8000
cd ..

echo.
echo [3/3] Installing frontend packages and starting on http://localhost:3000 ...
cd frontend
call npm install
if errorlevel 1 (
  echo.
  echo npm install failed - see the error above.
  pause
  exit /b 1
)
start "DG Album frontend" cmd /k npm run dev
cd ..

timeout /t 6 >nul
start "" http://localhost:3000
echo.
echo Studio console: http://localhost:3000
echo Client albums:  http://localhost:3000/e/^<link from the share screen^>
echo Close the two new windows to stop the app.
pause
