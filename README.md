<div align="center">

# InfraGuard

### *Better Roads. Cleaner Drainage. Stronger Communities.*

**A Full-Stack Civic Road Repair & Drainage Management Platform**

[![React](https://img.shields.io/badge/React-18.3-142C3B?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7_Strict-176B65?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Flask](https://img.shields.io/badge/Flask-3.1_REST_API-142C3B?logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-SQLite_%7C_PostgreSQL-176B65)](https://www.sqlalchemy.org/)
[![Scikit-learn](https://img.shields.io/badge/Scikit--learn-TF--IDF_%2B_LogReg-E7A83E?logo=scikitlearn&logoColor=142C3B)](https://scikit-learn.org/)

[Quick Start](#16-installation-instructions) • [Documentation](#documentation-index) • [Screenshots](#18-screenshots) • [Deployment](#20-deployment-architecture) • [Testing](#19-testing-results)

</div>

---

## 1. Project Title

**InfraGuard** — Civic Infrastructure Reporting, Intelligent Duplicate Prevention, Worker Dispatch, and Repair Verification Web Application.

## 2. Project Introduction

InfraGuard is a production-ready full-stack web application designed to streamline how citizens report road damage and drainage problems, how municipal administrators review and coordinate maintenance, and how field workers inspect, repair, and prove completion of assigned work — all backed by one centralized relational database.

## 3. Problem Statement

Local road damage (potholes, cracked pavement, broken asphalt) and drainage failures (blocked storm drains, waterlogging, overflowing culverts, broken covers) often go untracked due to disconnected reporting channels. Residents receive no status updates, duplicate complaints flood staff, worker dispatch lacks visibility, and completed repairs are rarely verified with before-and-after photographic evidence.

## 4. Project Objectives

- Enable ordinary citizens to report road and drainage defects in under two minutes with GPS/map location and photos.
- Prevent duplicate complaint clutter through multi-signal geospatial + NLP duplicate detection.
- Provide administrators with a centralized review queue, ML category suggestions, worker workload analytics, interactive maps, and PDF/CSV reporting.
- Equip maintenance workers with a mobile-first field dashboard to navigate to sites, start work, and submit completion evidence.
- Enforce strict role-based security and a verifiable 8-state complaint lifecycle where only administrators can mark complaints **Resolved**.

## 5. Proposed Solution

InfraGuard delivers a decoupled **React + TypeScript** frontend (featuring an interactive 3D Smart City & Underground Drainage Cutaway hero) paired with a versioned **Python Flask REST API (`/api/v1/*`)**, **SQLAlchemy** ORM (SQLite locally, PostgreSQL in production), **Scikit-learn** text classification & duplicate detection, **Leaflet/OpenStreetMap** mapping, and **ReportLab** PDF generation.

## 6. Main Features

- **Public Civic Website**: Interactive 360° 3D Smart City & Underground Drainage Cutaway (Three.js / R3F / Drei), live database statistics, services showcase, process timeline, public-safe complaint tracking, FAQ, Contact form, and WhatsApp assistance.
- **5-Step Citizen Reporting Wizard**: Category selection, description, GPS / interactive map / manual address, multi-photo upload with validation, and pre-submission duplicate check.
- **Intelligent Duplicate Detection**: Blocks redundant submissions within 100 m, ≥ 70% TF-IDF cosine similarity, same category, and 30-day window without blocking distinct nearby issues.
- **Real ML Text Classifier (`tfidf-logreg-v1.0`)**: Predicts `road_repair`, `drainage`, or `other` with confidence scores and human-in-the-loop review flags.
- **Admin Operations Suite**: Application Box, Approve/Reject workflow, Duplicate Alerts, Worker Management, Intelligent Assignment ranking, Side-by-Side Photo Verification, Infrastructure Map, Recharts Analytics, and PDF/CSV exports.
- **Mobile-First Worker Field App**: Assigned tasks, OpenStreetMap navigation link, Start Work confirmation, after-repair photo uploads, Returned for Correction resubmission (preserving prior evidence), and work history.

## 7. Three User Roles

| Role | Access Scope | Account Provisioning |
| --- | --- | --- |
| **Citizen** | Submit complaints, track own reports, view public remarks & approved repair photos, receive notifications, download complaint PDFs. | Public self-registration (`/register`) |
| **Administrator** | Full complaint review, approve/reject, worker management, assignment, repair verification (`Resolved` / `Returned`), duplicate alerts, analytics, maps, PDF/CSV exports. | Secure CLI command (`flask --app run.py create-admin`) |
| **Maintenance Worker** | View only assigned tasks, start work (`In Progress`), upload repair evidence (`Work Submitted`), resubmit returned tasks. Cannot resolve complaints directly. | Created exclusively by Administrators |

## 8. System Architecture

```mermaid
flowchart LR
    Browser["Desktop & Mobile Browsers"] --> Frontend["React 18 + TypeScript + Vite\n(Three.js, Leaflet, Recharts)"]
    Frontend -->|"HTTPS JSON + Bearer Token"| API["Flask REST API (/api/v1)\nAuth, RBAC, Services, ML, ReportLab"]
    API --> DB[("SQLAlchemy ORM\nSQLite (Dev) / PostgreSQL (Prod)")]
    API --> Storage[("Private Object Storage\nLocal Disk (Dev) / S3 or R2 (Prod)")]
```

Full diagrams: [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md)

## 9. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript (strict), Vite 6, Tailwind CSS, React Router v6, shadcn/ui (Radix), Lucide React, Motion, GSAP, Three.js / React Three Fiber / Drei, Axios, React Hook Form + Zod, Leaflet + OpenStreetMap, Recharts |
| **Backend** | Python 3.12, Flask 3.1, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-CORS, Flask-Limiter, Werkzeug, Pydantic, Scikit-learn, ReportLab, Pillow, Gunicorn, Boto3 |
| **Database** | SQLite (local development) • PostgreSQL via `psycopg[binary]` (production) |
| **Testing** | Pytest (backend integration & security), Vitest + React Testing Library (frontend UI & routing), live Chromium E2E |

## 10. Database Architecture

12 normalized relational tables managed via Alembic migrations: `users`, `complaints`, `complaint_sequences`, `complaint_images`, `worker_assignments`, `worker_availability`, `status_history`, `repair_evidence`, `notifications`, `audit_logs`, `duplicate_detection_attempts`, and `contact_inquiries`. Every complaint receives a collision-free yearly ID (`IG-2026-00001`).

Full ERD & schema: [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)

## 11. Complaint Lifecycle

`Pending` → `Approved` → `Assigned` → `In Progress` → `Work Submitted` → `Resolved` (with `Rejected` from `Pending`, and `Returned for Correction` from `Work Submitted` preserving all historical evidence). Every transition is validated centrally and logged to `StatusHistory` and `AuditLog`.

## 12. AI / ML Features

- **Text Classifier (`tfidf-logreg-v1.0`)**: Scikit-learn TF-IDF (unigrams + bigrams) + L2-regularized Logistic Regression trained on 180 documented civic examples (80/20 stratified split) achieving **91.67% held-out accuracy** and **91.57% Macro F1**.
- **Rule-Based Priority Suggestions**: Transparent urgency scoring based on category, issue type, keywords, and nearby active complaints (always overridable by admins).

Details: [docs/MACHINE_LEARNING.md](docs/MACHINE_LEARNING.md)

## 13. Duplicate Detection

Requires **all four conditions**: same category + within 30 days + within 100 m (Haversine with bounding-box index pre-filter) + ≥ 70% TF-IDF cosine similarity. Re-checked authoritatively inside the backend database transaction (`409 Conflict` on duplicate).

Details: [docs/DUPLICATE_DETECTION.md](docs/DUPLICATE_DETECTION.md)

## 14. Maps & Location Functionality

Built with **Leaflet** and **OpenStreetMap**:
- **Citizen**: Browser GPS (on explicit opt-in), interactive draggable map pin, or manual address entry.
- **Admin**: Full municipal complaint map with category/status filters and detail previews.
- **Worker**: Assigned site map with one-tap **Open in Maps** navigation.

## 15. Security Architecture

Salted Werkzeug password hashing, signed expiring bearer tokens with instant revocation via `token_version`, strict server-side RBAC & ownership checks, Pillow image verification, path-traversal protection, private authorized image streaming (`/api/v1/complaints/files/<key>`), HTTP security headers, CSV formula-injection neutralization, rate limiting, and production config validation.

Details: [docs/SECURITY.md](docs/SECURITY.md)

## 16. Installation Instructions

See the complete beginner-friendly Windows 11 guide: **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

**Quick Setup (Windows 11 PowerShell):**
```powershell
.\setup.bat
cd backend
.\venv\Scripts\flask.exe --app run.py create-admin
```

## 17. Running Instructions

```powershell
# Start both Flask (http://127.0.0.1:5000) and React (http://localhost:5173)
.\start.bat

# Stop both servers cleanly
.\stop.bat
```

## 18. Screenshots

| Public Website & Interactive 3D Smart City | Citizen Dashboard |
| :---: | :---: |
| ![InfraGuard 3D Smart City Hero](docs/screenshots/homepage-3d-hero.png) | ![InfraGuard Citizen Dashboard](docs/screenshots/citizen-dashboard.png) |

| Admin Operations Dashboard | Mobile Worker Field Dashboard (`390×844`) |
| :---: | :---: |
| ![InfraGuard Admin Dashboard](docs/screenshots/admin-dashboard.png) | ![InfraGuard Mobile Worker Dashboard](docs/screenshots/worker-dashboard-mobile.png) |

## 19. Testing Results

- **Backend Pytest Suite**: **12 / 12 PASSED** (auth, RBAC, lifecycle, duplicate scenarios, ML classifier, security headers, SQLi/traversal/upload attacks, CSV neutralization, production config guardrails).
- **Frontend Vitest + RTL Suite**: **7 / 7 PASSED** (UI library, forms, Zod validation, mobile navbar, tracking widget).
- **Live Browser E2E Verification**: Full Public, Citizen, Admin, and Mobile Worker journeys verified end-to-end against live Flask + SQLite with **0 uncaught JS errors**.

Full report: [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md)

## 20. Deployment Architecture

- **Frontend**: **Vercel** (`frontend/` root, Vite build, `frontend/vercel.json` SPA rewrites) — [docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md)
- **Backend**: **Render** (`backend/` root, `gunicorn wsgi:app`, `render.yaml`, `/api/v1/health`) — [docs/BACKEND_DEPLOYMENT.md](docs/BACKEND_DEPLOYMENT.md)
- **Database**: Managed **PostgreSQL** with SSL — [docs/DATABASE_DEPLOYMENT.md](docs/DATABASE_DEPLOYMENT.md)
- **Media Storage**: Private **Cloudflare R2 / AWS S3** bucket via `S3StorageBackend` (`boto3`).

## 21. Limitations

- Password reset email/SMS delivery requires configuring an external SMTP/SMS provider in production (`ALLOW_DEV_RESET_TOKEN_RESPONSE=false`).
- The `tfidf-logreg-v1.0` classifier is trained on 180 English examples; non-English descriptions flag `needs_admin_review: true` for human review.
- Cloud deployment on GitHub, Vercel, Render, PostgreSQL, and R2/S3 requires the project owner's personal accounts and credentials (exact step-by-step guides provided).

## 22. Future Improvements

- Multilingual (English + Urdu / Roman-Urdu) NLP training corpus and larger labeled dataset.
- Transactional email/SMS notifications (SendGrid / Twilio / WhatsApp Business API).
- Optional PostGIS spatial indexing for large metropolitan datasets (100k+ complaints).
- Offline-first PWA caching for field workers in low-connectivity areas.

## 23. Credits & License

Developed as a Web Development civic-technology project. Licensed under the terms in [LICENSE](LICENSE).

---

## Documentation Index

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [System & Deployment Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Schema & ERD](docs/DATABASE_SCHEMA.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Authentication & RBAC](docs/AUTHENTICATION.md)
- [Duplicate Detection](docs/DUPLICATE_DETECTION.md)
- [Machine Learning & Priority Engine](docs/MACHINE_LEARNING.md)
- [Citizen User Guide](docs/USER_GUIDE.md)
- [Administrator Guide](docs/ADMIN_GUIDE.md)
- [Worker Field Guide](docs/WORKER_GUIDE.md)
- [Security Architecture](docs/SECURITY.md)
- [Testing & Security Audit Report](docs/TESTING_REPORT.md)
- [Windows 11 Installation Guide](docs/INSTALLATION.md)
- [GitHub Upload Guide](docs/GITHUB_GUIDE.md)
- [Vercel Frontend Deployment Guide](docs/VERCEL_DEPLOYMENT.md)
- [Render Backend & Object Storage Guide](docs/BACKEND_DEPLOYMENT.md)
- [PostgreSQL Database Deployment Guide](docs/DATABASE_DEPLOYMENT.md)
- [Final Project Handover](docs/FINAL_PROJECT_HANDOVER.md)
