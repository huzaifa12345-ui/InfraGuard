@echo off
setlocal enabledelayedexpansion

echo ==============================================================================
echo   InfraGuard - Local SQLite Database Reset (DESTRUCTIVE OPERATION)
echo ==============================================================================
echo.
echo [WARNING] This script will PERMANENTLY DELETE your local SQLite database:
echo           backend\instance\infraguard.db
echo.
echo           All local users, complaints, assignments, notifications, and logs
echo           will be erased and recreated from Alembic migrations.
echo           (Production PostgreSQL databases are NOT affected by this script.)
echo.

set /p "CONFIRM=Type RESET in all caps to continue (or press Enter to cancel): "
if not "%CONFIRM%"=="RESET" (
    echo.
    echo [CANCELLED] Database reset aborted. No files were deleted.
    exit /b 0
)

set "ROOT_DIR=%~dp0.."
for %%I in ("%ROOT_DIR%") do set "ROOT_DIR=%%~fI"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "DB_FILE=%BACKEND_DIR%\instance\infraguard.db"
set "UPLOADS_DIR=%BACKEND_DIR%\instance\uploads"

if not exist "%BACKEND_DIR%\venv\Scripts\flask.exe" (
    echo [ERROR] Python virtual environment not found at backend\venv.
    echo         Please run setup.bat first.
    exit /b 1
)

echo.
if exist "%DB_FILE%" (
    del /f /q "%DB_FILE%"
    if errorlevel 1 (
        echo [ERROR] Could not delete backend\instance\infraguard.db.
        echo         Stop the running Flask server first using stop.bat, then retry.
        exit /b 1
    )
    echo [OK] Deleted local SQLite database.
) else (
    echo [INFO] No existing local SQLite database found.
)

set /p "CLEAR_UPLOADS=Also delete local uploaded test images in backend\instance\uploads? (y/N): "
if /i "%CLEAR_UPLOADS%"=="y" (
    if exist "%UPLOADS_DIR%" (
        rmdir /s /q "%UPLOADS_DIR%"
        mkdir "%UPLOADS_DIR%"
        echo [OK] Cleared local test uploads directory.
    )
) else (
    echo [INFO] Preserved backend\instance\uploads.
)

echo.
echo [1/1] Recreating database schema via Alembic migrations...
pushd "%BACKEND_DIR%"
set "FLASK_APP=run.py"
"%BACKEND_DIR%\venv\Scripts\flask.exe" db upgrade
if errorlevel 1 (
    popd
    echo [ERROR] Failed to run database migrations.
    exit /b 1
)
popd

echo.
echo ==============================================================================
echo   Local database reset complete!
echo   Next step: Create an admin account with:
echo     cd backend ^&^& venv\Scripts\flask.exe --app run.py create-admin
echo ==============================================================================
exit /b 0
