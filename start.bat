@echo off
title VisionTrack AI - Full Stack Launcher
cd /d "%~dp0"

echo ====================================================================
echo             VisionTrack AI - Object Counting Suite
echo ====================================================================
echo.

:: 1. Verify Python and Node/npm
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python was not found in your system PATH.
    pause
    exit /b 1
)

call npm.cmd --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] npm.cmd was not found in your system PATH.
    pause
    exit /b 1
)

:: 2. Clean up any existing instances on ports 8000 and 5173
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8000" ^| findstr "LISTENING"') do (
    echo [INFO] Stopping previous backend on port 8000 - PID %%a
    taskkill /T /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173" ^| findstr "LISTENING"') do (
    echo [INFO] Stopping previous frontend on port 5173 - PID %%a
    taskkill /T /F /PID %%a >nul 2>&1
)

:: 3. Install frontend dependencies if node_modules is missing
if not exist "%~dp0frontend\node_modules" (
    echo [INFO] Installing frontend dependencies...
    pushd "%~dp0frontend"
    call npm.cmd install
    popd
)

:: 4. Start Backend (FastAPI on port 8000)
echo [INFO] Starting Backend API on http://localhost:8000 ...
start "VisionTrack_Backend" cmd /k "cd /d "%~dp0backend" && python -m uvicorn main:app --host 0.0.0.0 --port 8000"

:: 5. Start Frontend (Vite dev server on port 5173)
echo [INFO] Starting Frontend UI on http://localhost:5173 ...
start "VisionTrack_Frontend" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev"

:: 6. Wait for backend & frontend to come online, then open browser
echo [INFO] Waiting for servers to initialize...
python -c "import time,socket,urllib.request,webbrowser; exec('for _ in range(40):\n try:\n  socket.create_connection((\"127.0.0.1\",5173),0.5).close()\n  if urllib.request.urlopen(\"http://localhost:8000/api/health\",timeout=1).status==200: break\n except Exception: time.sleep(0.5)'); webbrowser.open('http://localhost:5173')" >nul 2>&1

echo.
echo ====================================================================
echo  VisionTrack AI is running!
echo  - Frontend UI : http://localhost:5173
echo  - Backend API : http://localhost:8000/docs
echo  - Built UI    : http://localhost:8000/app/
echo.
echo  Run stop.bat to shut down both frontend and backend.
echo ====================================================================
ping 127.0.0.1 -n 3 >nul
