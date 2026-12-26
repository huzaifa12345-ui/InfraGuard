# InfraGuard — PostgreSQL Production Database Guide

InfraGuard uses **SQLite** locally for zero-config development and **PostgreSQL** in production via SQLAlchemy (`psycopg[binary]`). Never use SQLite on Render's ephemeral disk in production.

---

## Step 1: Create a Managed PostgreSQL Database (Render)

1. In your **Render Dashboard** (<https://render.com/>), click **New → PostgreSQL**.
2. Set:
   - **Name**: `infraguard-db`
   - **Database**: `infraguard`
   - **User**: `infraguard_user`
   - **Region**: Same region as your `infraguard-api` web service (for lowest latency).
   - **Plan**: Free (for university demo) or Starter (for persistent production).
3. Click **Create Database** and wait ~1–2 minutes until Status shows **Available**.

*(Alternative providers such as Neon or Supabase PostgreSQL also work identically — just append `?sslmode=require` to `DATABASE_URL`.)*

---

## Step 2: Retrieve the Connection URL

1. Open your `infraguard-db` page in Render.
2. Copy the **Internal Database URL** (used by Render services in the same region) or **External Database URL** (used from your local PowerShell for admin tasks or backups).
3. Note: `backend/config.py` automatically normalizes legacy `postgres://` or `postgresql://` URLs into `postgresql+psycopg://` for SQLAlchemy 2.0 + `psycopg` v3.

---

## Step 3: Configure SSL & Environment Variable

In Render → `infraguard-api` → **Environment**:
- Set `DATABASE_URL` to your PostgreSQL connection string.
- If connecting over the public internet (e.g., Neon, Supabase, or Render External URL), ensure the URL ends with `?sslmode=require`.

---

## Step 4: Run Database Migrations

The Render Build Command automatically executes:
```bash
flask --app run.py db upgrade
```
To run migrations manually from Render Shell (or locally pointing at External `DATABASE_URL`):
```powershell
cd backend
$env:FLASK_ENV = "production"
$env:DATABASE_URL = "postgresql+psycopg://USER:PASSWORD@HOST:5432/infraguard?sslmode=require"
$env:SECRET_KEY = "your-production-secret-key"
.\venv\Scripts\flask.exe --app run.py db upgrade
```

---

## Step 5: Create the Initial Production Administrator

Run the one-time CLI command in Render **Shell** (or from your local PowerShell using the External `DATABASE_URL`):
```bash
flask --app run.py create-admin
```
Enter a strong production email and password. Never commit these credentials to GitHub.

---

## Step 6: Verify Database Connectivity

Visit `https://<your-render-service>.onrender.com/api/v1/health` and confirm:
```json
"database": "connected"
```

---

## Step 7: Backup & Restore Procedures

### Create a SQL Backup (`pg_dump`)
Install PostgreSQL client tools locally and run using your **External Database URL**:
```powershell
pg_dump "postgresql://USER:PASSWORD@HOST:5432/infraguard?sslmode=require" --format=custom --file="infraguard_backup_$(Get-Date -Format yyyyMMdd).dump"
```

### Restore from a Backup (`pg_restore`)
```powershell
pg_restore --clean --no-owner --dbname="postgresql://USER:PASSWORD@HOST:5432/infraguard?sslmode=require" "infraguard_backup_YYYYMMDD.dump"
```
Store backups securely outside the Git repository (never commit `.dump` or `.sql` database backups to GitHub).
