@echo off
setlocal enabledelayedexpansion

echo ========================================================================
echo   InfraGuard — One-Click Setup (Windows)
echo   Report. Repair. Rebuild.
echo ========================================================================
echo.

REM 1. Detect compatible Python (3.11 or 3.12+)
where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python was not found in PATH.
    echo Please install Python 3.11 or 3.12 from https://www.python.org/downloads/
    echo and check "Add Python to PATH" during installation.
    pause
    exit /b 1
)

for /f "tokens=2 delims= " %%v in ('python --version 2^>^&1') do set PYVER=%%v
echo [1/6] Detected Python %PYVER%

REM 2. Create virtual environment if missing
if not exist ".venv\Scripts\python.exe" (
    echo [2/6] Creating isolated virtual environment (.venv)...
    python -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
) else (
    echo [2/6] Existing virtual environment (.venv) detected.
)

REM 3. Install verified dependencies (pure-Python SQLAlchemy flag for WDAC safety)
echo [3/6] Installing verified Python dependencies...
set DISABLE_SQLALCHEMY_CEXT=1
.venv\Scripts\python.exe -m pip install --upgrade pip >nul 2>nul
.venv\Scripts\python.exe -m pip install Flask==3.1.0 Flask-SQLAlchemy==3.1.1 Flask-Migrate==4.1.0 Flask-Login==0.6.3 Flask-WTF==1.2.2 email-validator==2.2.0 Flask-Limiter==3.12 python-dotenv==1.1.0 Pillow==11.1.0 reportlab==4.3.1 waitress==3.0.2 pytest==8.3.5 scikit-learn==1.6.1 joblib==1.4.2
.venv\Scripts\python.exe -m pip install --no-deps --no-binary sqlalchemy SQLAlchemy==2.0.40
if errorlevel 1 (
    echo [ERROR] Dependency installation failed. Verify internet connectivity and retry.
    pause
    exit /b 1
)

REM 4. Prepare .env with a generated random local SECRET_KEY if missing
if not exist ".env" (
    echo [4/6] Creating .env with a newly generated local SECRET_KEY...
    copy .env.example .env >nul
    .venv\Scripts\python.exe -c "import secrets, pathlib; p=pathlib.Path('.env'); txt=p.read_text(encoding='utf-8'); p.write_text(txt.replace('replace-with-a-long-random-secret-key-min-32-chars', secrets.token_hex(32)), encoding='utf-8')"
) else (
    echo [4/6] Existing .env configuration preserved.
)

REM 5. Run database migrations (never deletes existing database records)
echo [5/6] Applying database migrations...
set FLASK_APP=run.py
.venv\Scripts\python.exe -m flask db upgrade
if errorlevel 1 (
    echo [ERROR] Database migration failed.
    pause
    exit /b 1
)

REM 6. Validate ML model artifacts and optionally seed demo records
echo [6/6] Validating ML model artifacts...
if not exist "ml\trained_models\text_classifier.joblib" (
    echo       Training TF-IDF + Logistic Regression text classifier...
    .venv\Scripts\python.exe ml\text_classifier\train.py
) else (
    echo       [OK] Text classifier found: ml\trained_models\text_classifier.joblib
)

if not exist "ml\trained_models\image_relevance_mobilenetv3.pt" (
    echo       [INFO] Optional PyTorch image model not found: ml\trained_models\image_relevance_mobilenetv3.pt
    echo              Uploads will safely use the Manual Administrative Review pathway until trained.
    echo              See docs\DATASET_SOURCES.md for training instructions.
) else (
    echo       [OK] Image relevance classifier found.
)

if /I "%~1"=="--demo" (
    echo       Seeding fictional demonstration accounts and sample complaints...
    .venv\Scripts\python.exe scripts\seed_demo.py
) else (
    echo.
    set /p SEEDCHOICE="Seed fictional demonstration accounts & sample complaints? (Y/N) [Y]: "
    if /I "!SEEDCHOICE!"=="" set SEEDCHOICE=Y
    if /I "!SEEDCHOICE!"=="Y" (
        .venv\Scripts\python.exe scripts\seed_demo.py
    )
)

echo.
echo ========================================================================
echo   Setup complete! Double-click start.bat to launch InfraGuard.
echo ========================================================================
endlocal
