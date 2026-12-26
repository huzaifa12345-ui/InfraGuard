# InfraGuard — Backend Deployment Guide (Render) & Production Object Storage

This guide explains how to deploy the Python Flask REST API on **Render** (<https://render.com/>), configure **persistent S3-compatible object storage** for private uploads, and connect it securely to your Vercel frontend.

> **Prerequisite**: Push your code to GitHub ([GITHUB_GUIDE.md](GITHUB_GUIDE.md)) and create your PostgreSQL database ([DATABASE_DEPLOYMENT.md](DATABASE_DEPLOYMENT.md)).

---

## Step 1: Create a Render Account

1. Go to <https://render.com/> and click **Get Started for Free**.
2. Sign in with **GitHub** and grant Render access to your **`InfraGuard`** repository.

---

## Step 2: Create a Web Service

You can either click **New → Blueprint** (which reads `render.yaml` from the repo root automatically) or create the service manually:

1. Click **New → Web Service**.
2. Select your **`InfraGuard`** GitHub repository.
3. Configure service settings:

| Setting | Exact Value |
| --- | --- |
| **Name** | `infraguard-api` |
| **Language / Runtime** | `Python 3` |
| **Branch** | `main` |
| **Root Directory** | `backend` |
| **Build Command** | `pip install --upgrade pip && pip install -r requirements.txt && flask --app run.py db upgrade` |
| **Start Command** | `gunicorn wsgi:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120` |
| **Health Check Path** | `/api/v1/health` |

> **Why Gunicorn?** Flask's built-in `run.py` server is strictly for local development. `gunicorn wsgi:app` runs a multi-worker production WSGI server using `backend/wsgi.py`.

---

## Step 3: Set Up Persistent Production Object Storage (Cloudflare R2 or AWS S3)

Render's container filesystem is **ephemeral** (files saved locally are wiped on every restart or redeploy). InfraGuard includes `backend/app/storage/s3_storage.py` (`S3StorageBackend`) using `boto3`, which works with **Cloudflare R2** (generous free tier, zero egress fees) or **AWS S3**.

### Setting Up a Private Bucket (Cloudflare R2 Example)
1. Sign in to <https://dash.cloudflare.com/> → **R2 Object Storage** → **Create bucket** named `infraguard-uploads`.
2. **Keep Public Access DISABLED** — citizen complaint photos and repair evidence must remain private.
3. Go to **Manage R2 API Tokens → Create API Token** with *Object Read & Write* permissions scoped only to `infraguard-uploads`.
4. Copy the **Account Endpoint URL** (`https://<account-id>.r2.cloudflarestorage.com`), **Access Key ID**, and **Secret Access Key**.

InfraGuard streams private images through `/api/v1/complaints/files/<storage_key>` **only after verifying the user's bearer token and role/ownership**, so private photos are never exposed via public bucket URLs.

---

## Step 4: Configure Render Environment Variables

In Render → **Your Service → Environment**, add these variables (never commit real values to GitHub):

| Variable | Value / Notes |
| --- | --- |
| `FLASK_ENV` | `production` |
| `FLASK_DEBUG` | `false` |
| `PYTHON_VERSION` | `3.12.10` |
| `SECRET_KEY` | Strong 64-char random hex (`python -c "import secrets; print(secrets.token_hex(32))"`) |
| `DATABASE_URL` | Internal PostgreSQL connection string from Render (with `?sslmode=require` for external hosts) |
| `CORS_ORIGINS` | Exact Vercel frontend URL, e.g. `https://infraguard.vercel.app` (no trailing slash, never `*`) |
| `STORAGE_BACKEND` | `s3` |
| `S3_BUCKET_NAME` | `infraguard-uploads` |
| `S3_REGION` | `auto` (for Cloudflare R2) or e.g. `us-east-1` (for AWS S3) |
| `S3_ENDPOINT_URL` | `https://<account-id>.r2.cloudflarestorage.com` (leave blank for standard AWS S3) |
| `S3_ACCESS_KEY_ID` | Your R2 / S3 Access Key ID |
| `S3_SECRET_ACCESS_KEY` | Your R2 / S3 Secret Access Key |
| `ALLOW_DEV_RESET_TOKEN_RESPONSE` | `false` |
| `AUTH_TOKEN_MAX_AGE_SECONDS` | `86400` |
| `LOG_LEVEL` | `INFO` |

> `ProductionConfig.validate()` (`backend/config.py`) automatically blocks startup if `SECRET_KEY` is weak, `DATABASE_URL` is SQLite, or `CORS_ORIGINS` is `*`.

---

## Step 5: Deploy & Verify Health Check

1. Click **Create Web Service** (or **Manual Deploy → Deploy latest commit**).
2. Watch **Logs** until you see `Listening at: http://0.0.0.0:...` and Render marks the service **Live**.
3. Open `https://<your-render-service>.onrender.com/api/v1/health` in your browser.
4. **Expected JSON response**:
   ```json
   {
     "success": true,
     "message": "InfraGuard API is healthy.",
     "data": { "status": "healthy", "database": "connected", "environment": "production" }
   }
   ```

---

## Step 6: Connect Vercel & Render Securely

1. In **Vercel** → set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1` and redeploy.
2. In **Render** → set `CORS_ORIGINS=https://<your-vercel-app>.vercel.app` and save.
3. Because InfraGuard uses explicit `Authorization: Bearer <token>` headers over HTTPS rather than cross-site cookies, it avoids third-party cookie blocking on Safari/iOS while maintaining strict origin-checked CORS (`CORS_ORIGINS`) and `X-Frame-Options: DENY`.

---

## Step 7: Automatic GitHub Deployments & Rollbacks

- **Auto-Deploy**: With `autoDeploy: true`, every `git push` to `main` automatically rebuilds and redeploys Render (running `flask db upgrade` before Gunicorn starts).
- **Checking Logs**: Open Render → **Events** and **Logs** to inspect build or runtime output.
- **Rolling Back**: If a deployment fails, open **Events**, click the last known healthy commit, and choose **Rollback to this deploy**. Always verify both Vercel and Render are on compatible `main` commits after schema or API changes.
