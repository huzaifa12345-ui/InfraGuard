# InfraGuard — Frontend Deployment Guide (Vercel)

This guide explains how to host the InfraGuard React + TypeScript frontend online using **Vercel** (<https://vercel.com/>).

> **Prerequisite**: Upload your InfraGuard repository to GitHub first ([GITHUB_GUIDE.md](GITHUB_GUIDE.md)) and deploy your Flask backend on Render ([BACKEND_DEPLOYMENT.md](BACKEND_DEPLOYMENT.md)) so you have your live backend API URL.

---

## Step 1: Create a Vercel Account

1. Go to <https://vercel.com/> and click **Sign Up**.
2. Choose **Continue with GitHub** and authorize Vercel to access your GitHub account.

---

## Step 2: Import the `InfraGuard` Repository

1. From your Vercel Dashboard, click **Add New… → Project**.
2. Locate your **`InfraGuard`** GitHub repository and click **Import**.

---

## Step 3: Configure the Project Root Directory

Because InfraGuard is a monorepo (`frontend/` and `backend/`), tell Vercel where the React app lives:

1. Next to **Root Directory**, click **Edit**.
2. Select **`frontend`** and click **Continue**.

---

## Step 4: Verify Build & Output Settings

Vercel automatically detects Vite and reads `frontend/vercel.json`. Verify these exact settings:

| Setting | Value |
| --- | --- |
| **Framework Preset** | `Vite` |
| **Install Command** | `npm install` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |

### SPA Routing Protection (`frontend/vercel.json`)

`frontend/vercel.json` is already included in this repository with rewrite rules:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```
This guarantees that refreshing nested routes like `/admin/complaints/1`, `/citizen/report`, or `/track/IG-2026-00001` loads React Router cleanly instead of returning a `404 Not Found`.

---

## Step 5: Configure Environment Variables

Expand **Environment Variables** and add:

| Name | Example Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com/api/v1` |
| `VITE_APP_NAME` | `InfraGuard` |
| `VITE_API_TIMEOUT_MS` | `20000` |
| `VITE_DEFAULT_MAP_LAT` | `31.5204` |
| `VITE_DEFAULT_MAP_LNG` | `74.3587` |
| `VITE_DEFAULT_MAP_ZOOM` | `12` |

> **Security Warning**: **NEVER** put private passwords, `SECRET_KEY`, database credentials, or S3 keys in any `VITE_*` variable — all `VITE_*` variables are bundled into browser JavaScript and visible to visitors.

---

## Step 6: Deploy & Inspect Build Logs

1. Click **Deploy**.
2. Watch the **Build Logs** tab. A successful build ends with:
   `✓ built in ...s` and `Deployment Ready`.
3. Copy your live Vercel URL (e.g., `https://infraguard.vercel.app`).
4. **Important Next Step**: Go to your Render backend dashboard → **Environment** and set `CORS_ORIGINS` to your exact Vercel URL (`https://infraguard.vercel.app`), then save to redeploy the backend so cross-origin API calls succeed.

---

## Step 7: Test Your Live Website

Open your Vercel URL and verify:
- Homepage loads with the interactive 3D Smart City & Underground Cutaway.
- Navigating and refreshing `/about`, `/track`, `/login`, `/register` does **not** 404.
- Live statistics load from your Render backend (no CORS errors in DevTools Console).
- Citizen registration, login, 5-step complaint form, map picker, photo upload, and mobile responsive menu all work.

---

## Step 8: Optional Custom Domain & Automatic Deployments

- **Custom Domain**: In Vercel → **Project Settings → Domains**, add your domain (e.g., `infraguard.example.com`) and add the DNS `A` / `CNAME` record shown by Vercel. Remember to add the custom domain to Render's `CORS_ORIGINS` (comma-separated).
- **Automatic Deployments**: Every `git push` to `main` automatically triggers a fresh Vercel build. You can view logs or click **Instant Rollback** on any previous deployment in the **Deployments** tab.
