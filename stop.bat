@echo off
title Stopping VisionTrack AI
cd /d "%~dp0"

echo ====================================================================
echo             Stopping VisionTrack AI Application
echo ====================================================================
echo.

set KILLED=0

:: 1. Terminate dedicated Backend & Frontend console windows
taskkill /FI "WINDOWTITLE eq VisionTrack_Backend*" /T /F >nul 2>&1
if %errorlevel% equ 0 set KILLED=1

taskkill /FI "WINDOWTITLE eq VisionTrack_Frontend*" /T /F >nul 2>&1
if %errorlevel% equ 0 set KILLED=1

taskkill /FI "WINDOWTITLE eq VisionTrack AI Server*" /T /F >nul 2>&1
if %errorlevel% equ 0 set KILLED=1

:: 2. Terminate any process listening on port 8000 (Backend)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8000" ^| findstr "LISTENING"') do (
    echo [INFO] Stopping Backend on port 8000 - PID %%a
    taskkill /T /F /PID %%a >nul 2>&1
    set KILLED=1
)

:: 3. Terminate any process listening on port 5173 (Frontend)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173" ^| findstr "LISTENING"') do (
    echo [INFO] Stopping Frontend on port 5173 - PID %%a
    taskkill /T /F /PID %%a >nul 2>&1
    set KILLED=1
)

if %KILLED% equ 1 (
    echo.
    echo [SUCCESS] VisionTrack AI frontend and backend stopped.
) else (
    echo.
    echo [INFO] No active VisionTrack AI processes found on ports 8000 or 5173.
)

echo ====================================================================
ping 127.0.0.1 -n 2 >nul
