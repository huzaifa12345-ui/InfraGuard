# InfraGuard — Complete Beginner's GitHub Upload Guide (Windows 11)

This guide explains how to publish your InfraGuard source code to **GitHub** safely using **PowerShell**, even if you have never used Git before.

---

## Step 1: Create a GitHub Account

1. Open your browser and visit <https://github.com/>.
2. Click **Sign up** (or **Sign in** if you already have an account).
3. Complete the email verification and choose a memorable username (for example, `ali-khan-dev`).

---

## Step 2: Create a New Repository Named `InfraGuard`

1. After signing in, click the **`+`** icon in the top-right corner → **New repository**.
2. Set **Repository name** to: `InfraGuard`
3. Add a short description: `InfraGuard — Civic Road & Drainage Reporting and Maintenance Management Platform`
4. Choose visibility:
   - **Public**: Anyone (including university examiners and employers) can view your code, and free GitHub/Vercel/Render integrations work seamlessly.
   - **Private**: Only you and invited collaborators can see the code. (Vercel and Render can still deploy from private GitHub repos once connected.)
5. **Important**: Leave *"Add a README file"*, *"Add .gitignore"*, and *"Choose a license"* **UNCHECKED** because InfraGuard already contains all three files!
6. Click **Create repository**.

---

## Step 3: Verify Protected & Required Project Files

Before uploading, understand the four root files already prepared in your project:

- `.gitignore`: Automatically prevents Git from uploading private or bulky files:
  - `backend/.env` and `frontend/.env` (your real secrets)
  - `backend/instance/*.db` (local SQLite databases)
  - `backend/instance/uploads/` (private uploaded photos)
  - `backend/venv/` (Python virtual environment)
  - `frontend/node_modules/` and `frontend/dist/` (installed JS packages and build artifacts)
- `README.md`: The main homepage of your GitHub repository.
- `LICENSE`: Open-source license for the codebase.
- `backend/.env.example` & `frontend/.env.example`: Safe templates with placeholder values (no real passwords or API keys).

---

## Step 4: Open the Project Folder in PowerShell

1. Open **VS Code** (or **Windows Terminal / PowerShell**).
2. In VS Code, press `` Ctrl + ` `` to open the built-in PowerShell terminal.
3. Navigate to your project folder and confirm you are in the right place:

```powershell
cd "d:\Projects\Web InfraGuard Final"
pwd
dir
```

You should see `backend`, `frontend`, `docs`, `scripts`, `README.md`, and `.gitignore`.

*(First-time Git users only)* — Tell Git your name and email so commits are attributed to you:
```powershell
git config --global user.name "Your Full Name"
git config --global user.email "your.email@example.com"
```

---

## Step 5: Initialize Git & Inspect Staged Files

Run these commands one by one:

```powershell
git init
git status
git add .
git status
```

**Inspect the `git status` output carefully before committing!**
- You **SHOULD** see `frontend/src/...`, `backend/app/...`, `docs/...`, `README.md`, `.gitignore`, `render.yaml`, `frontend/vercel.json`.
- You **MUST NOT** see `backend/.env`, `frontend/.env`, `backend/venv/`, `frontend/node_modules/`, or `backend/instance/infraguard.db`.

---

## Step 6: Create Your First Commit

A **commit** is a permanent snapshot of your staged files with a message describing what changed:

```powershell
git commit -m "Initial InfraGuard project"
```

**Expected output**: A summary showing `create mode 100644 ...` for all project files.

---

## Step 7: Connect to GitHub and Push

Replace **`YOUR_USERNAME`** with your actual GitHub username from Step 1 (do not keep `YOUR_USERNAME` literally):

```powershell
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/InfraGuard.git
git push -u origin main
```

When you run `git push`, a **GitHub sign-in popup** (Git Credential Manager) will appear in Windows. Click **Sign in with your browser** and authorize Git.

**Expected output**:
```text
branch 'main' set up to track 'origin/main'.
```

---

## Step 8: Verify Your Upload on GitHub

Open `https://github.com/YOUR_USERNAME/InfraGuard` in your browser and verify:
- Your `README.md` renders cleanly with screenshots and badges.
- Folders `frontend/`, `backend/`, `docs/`, `scripts/`, and `deployment/` are all visible.
- `backend/.env`, `frontend/.env`, `node_modules/`, `venv/`, and `infraguard.db` are **NOT** present.

---

## Step 9: How to Push Future Updates

Whenever you edit code later, run these three commands from the project root:

```powershell
git status
git add .
git commit -m "Update InfraGuard features"
git push
```

---

## Step 10: Beginner Troubleshooting

| Problem | Solution |
| --- | --- |
| **`git` is not recognized** | Install Git from <https://git-scm.com/download/win>, then close and reopen PowerShell. |
| **Repository not found** | Check your GitHub username spelling in the remote URL (`git remote -v`). Fix with `git remote set-url origin https://github.com/YOUR_USERNAME/InfraGuard.git`. |
| **Authentication failed** | Update Git Credential Manager or sign in via browser popup when prompted. Never paste your GitHub account password; use browser OAuth or a Personal Access Token (PAT). |
| **`remote origin already exists`** | Update the existing URL instead of adding: `git remote set-url origin https://github.com/YOUR_USERNAME/InfraGuard.git`. |
| **Push rejected (`non-fast-forward`)** | The remote branch has commits you don't have locally (e.g., if you created a README on GitHub). Run `git pull origin main --rebase` then `git push -u origin main`. |
| **Merge conflicts** | Open the conflicting file in VS Code, choose *Accept Current* or *Accept Incoming*, save, then run `git add .` and `git rebase --continue` (or `git commit`). |
| **File exceeds 100 MB (Large files)** | Ensure `venv/`, `node_modules/`, and large videos/databases are in `.gitignore`. Remove accidentally tracked large files with `git rm --cached <file>`. |
| **Accidentally committed a secret (`.env` / API key)** | **Simply deleting the file in a new commit does NOT erase it from Git history!** Immediately **rotate/regenerate** the exposed secret (`SECRET_KEY`, DB password, S3 keys), add the file to `.gitignore`, remove it from history using `git filter-repo` (or BFG Repo-Cleaner), and force-push. |
