@echo off
setlocal enabledelayedexpansion

echo ==============================================================================
echo   InfraGuard - Starting Development Servers
echo ==============================================================================
echo.

set "ROOT_DIR=%~dp0.."
for %%I in ("%ROOT_DIR%") do set "ROOT_DIR=%%~fI"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "FRONTEND_DIR=%ROOT_DIR%\frontend"

:: Dependency checks
if not exist "%BACKEND_DIR%\venv\Scripts\python.exe" (
    echo [ERROR] Backend virtual environment not found at backend\venv.
    echo         Please run setup.bat first.
    exit /b 1
)

if not exist "%FRONTEND_DIR%\node_modules" (
    echo [ERROR] Frontend node_modules not found.
    echo         Please run setup.bat first.
    exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not available on PATH.
    exit /b 1
)

:: Ensure .env files exist (never overwrites existing files or resets DB)
if not exist "%BACKEND_DIR%\.env" (
    if exist "%BACKEND_DIR%\.env.example" (
        copy "%BACKEND_DIR%\.env.example" "%BACKEND_DIR%\.env" >nul
        echo [INFO] Created backend\.env from backend\.env.example
    )
)
if not exist "%FRONTEND_DIR%\.env" (
    if exist "%FRONTEND_DIR%\.env.example" (
        copy "%FRONTEND_DIR%\.env.example" "%FRONTEND_DIR%\.env" >nul
        echo [INFO] Created frontend\.env from frontend\.env.example
    )
)

echo [1/2] Starting Flask Backend API (http://127.0.0.1:5000)...
start "InfraGuard-Backend" /D "%BACKEND_DIR%" cmd /k ""%BACKEND_DIR%\venv\Scripts\python.exe" run.py"

echo [2/2] Starting React Vite Frontend (http://localhost:5173)...
start "InfraGuard-Frontend" /D "%FRONTEND_DIR%" cmd /k "npm run dev"

echo.
echo ==============================================================================
echo   InfraGuard servers launched in separate terminal windows:
echo     Backend API:  http://127.0.0.1:5000/api/v1/health
echo     Frontend App: http://localhost:5173
echo   Run stop.bat to stop both servers.
echo ==============================================================================
exit /b 0
