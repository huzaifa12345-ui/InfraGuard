# InfraGuard — Installation Guide

## System Requirements
- **Operating System:** Windows 10/11 (primary target with `setup.bat` / `start.bat`), or Linux/macOS with Python 3.11/3.12.
- **Python:** Python 3.11 or 3.12 (verified on `Python 3.12.10`).
- **RAM / Disk:** Minimum 2 GB RAM, ~500 MB free disk space (2+ GB if installing PyTorch for image model training).
- **Network:** Required once during `setup.bat` to download Python packages from PyPI, and in the browser for CDN frontend libraries and OpenStreetMap tiles.

## Option A — One-Click Windows Installation (Recommended)
1. Extract `InfraGuard-Complete.zip` to a local folder (e.g., `D:\InfraGuard`).
2. Double-click **`setup.bat`** (or run `setup.bat --demo` from Command Prompt).
   - Creates `.venv`, installs verified dependencies (with pure-Python SQLAlchemy for Windows Application Control compatibility), generates a random `SECRET_KEY` in `.env`, runs `flask db upgrade`, validates `ml/trained_models/text_classifier.joblib`, and optionally seeds fictional demo accounts.
3. Double-click **`start.bat`**.
   - Verifies setup, starts Waitress on `http://127.0.0.1:5000`, confirms `/health`, and opens your default browser automatically.

## Option B — Manual Installation (PowerShell / Bash)
```powershell
python -m venv .venv
$env:DISABLE_SQLALCHEMY_CEXT = "1"
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
$env:FLASK_APP = "run.py"
.venv\Scripts\python.exe -m flask db upgrade
.venv\Scripts\python.exe scripts\seed_demo.py
.venv\Scripts\python.exe run.py
```

## Provisioning a Custom Administrator Account
```powershell
$env:FLASK_APP = "run.py"
.venv\Scripts\python.exe -m flask create-admin
```

## Troubleshooting
- **Windows Application Control blocks `pip.exe` or Cython `.pyd`:** Always invoke `.venv\Scripts\python.exe -m pip ...` and set `DISABLE_SQLALCHEMY_CEXT=1` when installing `SQLAlchemy==2.0.40` (handled automatically by `setup.bat`).
- **Port 5000 in use:** Set `PORT=5050` in `.env` and restart `start.bat`.
- **Browser GPS blocked:** Browser geolocation requires `https://` or `http://127.0.0.1` / `localhost`. Use the manual map pin and address fields if GPS is denied.
