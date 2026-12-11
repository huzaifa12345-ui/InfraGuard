@echo off
setlocal

echo ========================================================================
echo   InfraGuard — Starting Local Application Server
echo ========================================================================

if not exist ".venv\Scripts\python.exe" (
    echo [INFO] Initial setup has not been completed yet.
    set /p RUNSETUP="Run one-click setup.bat now? (Y/N) [Y]: "
    if /I "%RUNSETUP%"=="" set RUNSETUP=Y
    if /I "%RUNSETUP%"=="Y" (
        call setup.bat
        if errorlevel 1 exit /b 1
    ) else (
        echo Please run setup.bat before starting InfraGuard.
        pause
        exit /b 1
    )
)

set FLASK_APP=run.py
set USE_WAITRESS=true

echo [1/3] Launching InfraGuard via Waitress on http://127.0.0.1:5000 ...
start "InfraGuard Server" /B .venv\Scripts\python.exe run.py

echo [2/3] Waiting for server health check (http://127.0.0.1:5000/health)...
.venv\Scripts\python.exe -c "import time, urllib.request, sys
for _ in range(25):
    try:
        with urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=2) as r:
            if r.status == 200:
                print('[OK] InfraGuard is live at http://127.0.0.1:5000')
                sys.exit(0)
    except Exception:
        time.sleep(0.5)
print('[WARN] Server did not respond within 12 seconds. Check console output above.')
sys.exit(1)"

if not errorlevel 1 (
    echo [3/3] Opening browser to http://127.0.0.1:5000 ...
    start "" "http://127.0.0.1:5000"
)

echo.
echo Press Ctrl+C or close this window to stop the local InfraGuard server.
pause >nul
endlocal
