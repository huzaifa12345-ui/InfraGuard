@echo off
setlocal enabledelayedexpansion

echo ==============================================================================
echo   InfraGuard - Stopping Development Servers
echo ==============================================================================
echo.

echo Stopping InfraGuard-Backend window (if running)...
taskkill /FI "WINDOWTITLE eq InfraGuard-Backend*" /T /F >nul 2>&1

echo Stopping InfraGuard-Frontend window (if running)...
taskkill /FI "WINDOWTITLE eq InfraGuard-Frontend*" /T /F >nul 2>&1

:: Also release listeners on default dev ports 5000 (Flask) and 5173 (Vite)
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5000 " ^| findstr "LISTENING"') do (
    echo Stopping process %%P on port 5000...
    taskkill /PID %%P /T /F >nul 2>&1
)

for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    echo Stopping process %%P on port 5173...
    taskkill /PID %%P /T /F >nul 2>&1
)

echo.
echo [OK] InfraGuard development servers stopped.
exit /b 0
