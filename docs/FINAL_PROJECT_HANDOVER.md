# InfraGuard — Final Project Handover Document

## 1. Application Overview

**InfraGuard** is a complete, full-stack civic road repair and drainage management web application built for university submission, GitHub publication, and cloud deployment. It serves three distinct roles — **Citizens**, **Administrators**, and **Maintenance Workers** — through one centralized relational database and versioned REST API (`/api/v1/*`).

---

## 2. Technologies Used

- **Frontend**: React `18.3.1`, TypeScript `5.7.3` (strict), Vite `6.4.6`, Tailwind CSS, React Router v6, shadcn/ui (Radix), Lucide React, Motion, GSAP, Three.js / React Three Fiber / Drei, Axios, React Hook Form + Zod, Leaflet + OpenStreetMap, Recharts.
- **Backend**: Python `3.12.10`, Flask `3.1.3`, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-CORS, Flask-Limiter, Werkzeug, Pydantic, Scikit-learn, ReportLab, Pillow, Gunicorn, Boto3, `psycopg[binary]`.
- **Database**: SQLite (local development) and PostgreSQL (production via `DATABASE_URL`).
- **Storage**: Local private directory (`backend/instance/uploads`) locally; S3-compatible private bucket (`S3StorageBackend` for Cloudflare R2 / AWS S3) in production.

---

## 3. Local Installation & Startup (Windows 11)

Full beginner guide: [docs/INSTALLATION.md](INSTALLATION.md)

```powershell
# 1. One-time setup (creates venv, installs Python & Node packages, copies .env files, runs SQLite migrations)
.\setup.bat

# 2. Create initial Administrator account (one-time CLI command)
cd backend
.\venv\Scripts\flask.exe --app run.py create-admin

# 3. Start both Flask (http://127.0.0.1:5000) and React (http://localhost:5173)
cd ..
.\start.bat

# 4. Stop both servers cleanly
.\stop.bat
```

To reset your local SQLite database safely (requires typing `RESET` to confirm):
```powershell
.\reset_database.bat
```

---

## 4. Deployment Status & Configuration Placeholders

> **Honesty & Accuracy Note**: Because GitHub, Vercel, Render, PostgreSQL, and Cloudflare R2 / AWS S3 require the project owner's personal accounts and credentials, external cloud deployments have **not** been executed from this local workspace. All production configuration files (`frontend/vercel.json`, `render.yaml`, `backend/wsgi.py`, `backend/requirements.txt`, `backend/app/storage/s3_storage.py`, `backend/config.py`) are prepared and ready. Replace the placeholders below once you complete the step-by-step guides.

| Item | Current Status | URL / Placeholder (Fill In After Deploying) | Guide |
| --- | --- | --- | --- |
| **GitHub Repository** | Ready to push (`.gitignore` verified) | `https://github.com/<YOUR_USERNAME>/InfraGuard` | [GITHUB_GUIDE.md](GITHUB_GUIDE.md) |
| **Frontend (Vercel)** | `frontend/vercel.json` ready | `https://<your-project>.vercel.app` | [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) |
| **Backend API (Render)** | `render.yaml` & `backend/wsgi.py` ready | `https://<your-api>.onrender.com` | [BACKEND_DEPLOYMENT.md](BACKEND_DEPLOYMENT.md) |
| **Health Check Endpoint** | Verified locally (`200 OK`) | `https://<your-api>.onrender.com/api/v1/health` | [BACKEND_DEPLOYMENT.md](BACKEND_DEPLOYMENT.md) |
| **Production Database** | PostgreSQL `psycopg` & SSL ready | Render Managed PostgreSQL (`infraguard-db`) | [DATABASE_DEPLOYMENT.md](DATABASE_DEPLOYMENT.md) |
| **Production Media Storage** | `S3StorageBackend` (`boto3`) ready | Private Cloudflare R2 or AWS S3 bucket (`infraguard-uploads`) | [BACKEND_DEPLOYMENT.md](BACKEND_DEPLOYMENT.md) |

---

## 5. Online Post-Deployment Verification Checklist

Once your Vercel frontend, Render backend, PostgreSQL database, and S3/R2 bucket are live, verify all 20 items on your public URLs:

1. [ ] Homepage loads with 3D Smart City & live stats (no CORS errors).
2. [ ] Citizen registration (`/register`) creates a new account.
3. [ ] Citizen login (`/login`) succeeds.
4. [ ] Admin login (using CLI-created account) succeeds.
5. [ ] Worker login (using admin-created account) succeeds.
6. [ ] Complaint creation generates `IG-2026-00001`.
7. [ ] GPS and manual Leaflet map pin selection work.
8. [ ] Image upload stores privately in S3/R2 and displays when authorized.
9. [ ] Duplicate complaint submission is blocked with existing ID warning.
10. [ ] Admin approves complaint and sets priority.
11. [ ] Admin assigns an available worker.
12. [ ] Worker starts work (`In Progress`).
13. [ ] Worker uploads after-repair evidence (`Work Submitted`).
14. [ ] Admin verifies before/after photos and marks `Resolved` (and test `Returned for Correction`).
15. [ ] Citizen sees `Resolved` status and public tracking timeline.
16. [ ] Notifications appear and mark as read.
17. [ ] Individual & admin PDF reports download cleanly.
18. [ ] Admin CSV export downloads cleanly.
19. [ ] Redeploy/restart Render and confirm PostgreSQL records & S3/R2 photos persist.
20. [ ] Mobile responsiveness verified on a real smartphone.

---

## 6. Verified Local Testing Summary

- **Backend Automated Suite (`pytest -v`)**: **12 / 12 PASSED**.
- **Frontend Automated Suite (`vitest run`)**: **7 / 7 PASSED**.
- **Frontend Production Build (`tsc -b && vite build`)**: **PASSED** (`0` TypeScript errors; `index` chunk `114 kB` gzip; lazy-loaded `SmartCityScene` `5.74 kB` gzip).
- **Live Browser E2E Verification**: Public Website (including redesigned 3D Smart City & 4 interactive hotspots), Citizen, Admin, and Mobile Worker workflows verified end-to-end with **0 uncaught JS errors**.

Detailed test evidence: [docs/TESTING_REPORT.md](TESTING_REPORT.md)

---

## 7. Known Limitations & Future Recommendations

- **External Cloud Provisioning**: Requires the owner's GitHub, Vercel, Render, and R2/S3 accounts (exact manual steps documented).
- **Password Reset Delivery**: Configure a production SMTP/SMS provider before enabling live password reset emails (`ALLOW_DEV_RESET_TOKEN_RESPONSE=false`).
- **ML Language Coverage**: Expand `civic_complaints_dataset.csv` with Urdu / Roman-Urdu and regional road terminology to increase classification coverage beyond English.
- **Optional PostGIS**: For very high complaint volumes (100k+ records), enable PostgreSQL PostGIS spatial indexing as an optional upgrade.
