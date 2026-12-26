# InfraGuard — Windows 11 Installation & Setup Guide

This guide walks you through installing and running **InfraGuard** on **Windows 11** from scratch. Every command is written for **Windows PowerShell**.

---

## 1. Required Software

Install the following free tools before starting:

1. **Python 3.11 or 3.12** — Download from <https://www.python.org/downloads/>
   - **Important**: On the first installer screen, check **"Add python.exe to PATH"** before clicking *Install Now*.
2. **Node.js (LTS)** — Download from <https://nodejs.org/> (includes `npm`).
3. **Git for Windows** — Download from <https://git-scm.com/download/win> (accept default options).
4. **Code Editor** — **VS Code** (<https://code.visualstudio.com/>) or **Antigravity**.

---

## 2. Verify Installations in PowerShell

Open **PowerShell** (press `Win + X` → **Terminal** or search *PowerShell*) and run:

```powershell
python --version
node --version
npm.cmd --version
git --version
```

**Expected successful output** (version numbers may be newer):
```text
Python 3.12.10
v22.x.x (or newer)
10.x.x (or newer)
git version 2.4x.x.windows.1
```

> **PowerShell Tip**: If Windows blocks `npm` with an execution policy message, always use `npm.cmd` (or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once).

---

## 3. Quick Setup Using Windows Batch Scripts (Recommended)

InfraGuard includes automated Windows 11 scripts in the project root:

| Script | Purpose |
| --- | --- |
| `setup.bat` | Checks Python & Node.js, creates `backend\venv`, installs backend & frontend packages, copies `.env.example` → `.env`, and runs SQLite migrations (non-destructive). |
| `start.bat` | Starts both Flask (`http://127.0.0.1:5000`) and React/Vite (`http://127.0.0.1:5173`). |
| `stop.bat` | Gracefully stops the running Flask and Vite processes started by `start.bat`. |
| `reset_database.bat` | **Destructive** — warns and asks you to type `RESET` before wiping and rebuilding local `backend\instance\infraguard.db`. |

To run quick setup from the project folder:
```powershell
.\setup.bat
```

---

## 4. Step-by-Step Manual Setup (PowerShell)

If you prefer running each step manually so you understand how everything works:

### Step 1: Open the project directory
```powershell
cd "d:\Projects\Web InfraGuard Final"
```

### Step 2: Create the Python virtual environment
```powershell
cd backend
python -m venv venv
```

### Step 3: Activate the virtual environment
```powershell
.\venv\Scripts\Activate.ps1
```
You should see `(venv)` at the beginning of your PowerShell prompt.

### Step 4: Install backend Python dependencies
```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### Step 5: Install frontend Node.js dependencies
Open a second PowerShell tab (or `cd ..\frontend`) and run:
```powershell
cd ..\frontend
npm.cmd install
```

### Step 6: Configure environment files
Copy the example templates (do not edit `.env.example` with secrets):
```powershell
cd ..
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```
Optionally generate a local `SECRET_KEY` and paste it into `backend\.env`:
```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

### Step 7 & 8: Initialize SQLite and run database migrations
```powershell
cd backend
$env:FLASK_APP = "run.py"
.\venv\Scripts\flask.exe db upgrade
```
**Expected output**: `Running upgrade ... -> a4c9f8e12b01` and creates `backend\instance\infraguard.db`.

### Step 9: Create the initial Administrator account
There is no public admin registration page. Run the secure CLI command:
```powershell
.\venv\Scripts\flask.exe --app run.py create-admin
```
Follow the prompts to enter the admin's **Full Name**, **Email**, **Phone**, and **Password** (minimum 8 characters).

### Step 10: Start the Flask Backend
```powershell
.\venv\Scripts\python.exe run.py
```
**Expected output**: Flask starts on `http://127.0.0.1:5000`. Verify health by opening `http://127.0.0.1:5000/api/v1/health` in your browser — you should see `"status": "healthy"`.

### Step 11: Start the React Frontend
In a **second** PowerShell window:
```powershell
cd "d:\Projects\Web InfraGuard Final\frontend"
npm.cmd run dev
```
**Expected output**: Vite starts on `http://localhost:5173`.

### Step 12: Open InfraGuard
Open your browser and visit:
- **Public Website & 3D Smart City**: <http://localhost:5173>
- **Login (Citizen / Admin / Worker)**: <http://localhost:5173/login>
- **Backend Health Check**: <http://127.0.0.1:5000/api/v1/health>

---

## 5. Running Automated Tests Locally

```powershell
# Backend tests (Pytest)
cd "d:\Projects\Web InfraGuard Final\backend"
.\venv\Scripts\pytest.exe -v

# Frontend tests (Vitest)
cd "d:\Projects\Web InfraGuard Final\frontend"
npm.cmd test
```
