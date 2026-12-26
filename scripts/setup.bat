@echo off
setlocal enabledelayedexpansion

echo ==============================================================================
echo   InfraGuard - Windows 11 Development Environment Setup
echo ==============================================================================
echo.

set "ROOT_DIR=%~dp0.."
for %%I in ("%ROOT_DIR%") do set "ROOT_DIR=%%~fI"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "FRONTEND_DIR=%ROOT_DIR%\frontend"

:: 1. Verify Python
where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not available on PATH.
    echo         Please install Python 3.11+ from https://www.python.org/downloads/
    echo         and check "Add python.exe to PATH" during installation.
    exit /b 1
)
for /f "delims=" %%V in ('python --version 2^>^&1') do set "PY_VER=%%V"
echo [OK] Found %PY_VER%

:: 2. Verify Node.js and npm
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not available on PATH.
    echo         Please install Node.js LTS from https://nodejs.org/
    exit /b 1
)
for /f "delims=" %%V in ('node --version 2^>^&1') do set "NODE_VER=%%V"
echo [OK] Found Node.js %NODE_VER%

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not available on PATH. Reinstall Node.js from https://nodejs.org/
    exit /b 1
)
for /f "delims=" %%V in ('call npm --version 2^>^&1') do set "NPM_VER=%%V"
echo [OK] Found npm %NPM_VER%
echo.

:: 3. Setup Backend Virtual Environment
echo [1/4] Setting up Python virtual environment in backend\venv...
if not exist "%BACKEND_DIR%\venv\Scripts\python.exe" (
    python -m venv "%BACKEND_DIR%\venv"
    if errorlevel 1 (
        echo [ERROR] Failed to create Python virtual environment.
        exit /b 1
    )
    echo [OK] Virtual environment created.
) else (
    echo [OK] Virtual environment already exists.
)

echo [2/4] Installing backend Python dependencies...
"%BACKEND_DIR%\venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 (
    echo [ERROR] Failed to upgrade pip.
    exit /b 1
)
"%BACKEND_DIR%\venv\Scripts\pip.exe" install -r "%BACKEND_DIR%\requirements.txt"
if errorlevel 1 (
    echo [ERROR] Failed to install backend Python packages.
    exit /b 1
)
echo [OK] Backend dependencies installed.
echo.

:: 4. Prepare Environment Files (non-destructive)
if not exist "%BACKEND_DIR%\.env" (
    if exist "%BACKEND_DIR%\.env.example" (
        copy "%BACKEND_DIR%\.env.example" "%BACKEND_DIR%\.env" >nul
        echo [OK] Created backend\.env from backend\.env.example
    )
) else (
    echo [OK] backend\.env already exists (preserved).
)

if not exist "%FRONTEND_DIR%\.env" (
    if exist "%FRONTEND_DIR%\.env.example" (
        copy "%FRONTEND_DIR%\.env.example" "%FRONTEND_DIR%\.env" >nul
        echo [OK] Created frontend\.env from frontend\.env.example
    )
) else (
    echo [OK] frontend\.env already exists (preserved).
)
echo.

:: 5. Initialize / Upgrade Local SQLite Database (non-destructive)
echo [3/4] Applying database migrations (non-destructive)...
pushd "%BACKEND_DIR%"
set "FLASK_APP=run.py"
if exist "%BACKEND_DIR%\migrations\env.py" (
    "%BACKEND_DIR%\venv\Scripts\flask.exe" db upgrade
) else (
    "%BACKEND_DIR%\venv\Scripts\flask.exe" init-db
)
if errorlevel 1 (
    popd
    echo [ERROR] Database initialization failed.
    exit /b 1
)
popd
echo [OK] Database ready.
echo.

:: 6. Install Frontend Dependencies
echo [4/4] Installing frontend Node.js dependencies...
pushd "%FRONTEND_DIR%"
call npm install
if errorlevel 1 (
    popd
    echo [ERROR] Failed to install frontend dependencies.
    exit /b 1
)
popd
echo [OK] Frontend dependencies installed.
echo.

echo ==============================================================================
echo   Setup complete! Run start.bat to launch InfraGuard.
echo ==============================================================================
exit /b 0
