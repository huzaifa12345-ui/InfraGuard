# InfraGuard Architecture & Technical Blueprint

## 1. Application Factory & Blueprints

InfraGuard uses a modular Flask application factory (`app/__init__.py`) with five role-separated blueprints:

- `public` (`/`) — Landing page ("Living City" interactive 3D hero, live database civic metrics, Leaflet map preview, accessibility & project overview, `/health` endpoint).
- `auth` (`/auth`) — Registration, login, logout, password hashing (Werkzeug PBKDF2/scrypt), rate limiting, CSRF protection, and role-based post-login routing.
- `citizen` (`/citizen`) — Citizen dashboard, guided complaint reporting foundation, complaint tracking, notifications, and authenticated private image access.
- `admin` (`/admin`) — Administrator dashboard, complaint triage queue, worker management, audit log inspection, and lifecycle approval controls.
- `worker` (`/worker`) — Field worker dashboard, active assignments, availability toggle, progress updates, and repair evidence uploads.

## 2. Database Schema (16 Normalized Tables)

SQLite foreign-key enforcement (`PRAGMA foreign_keys=ON`) is attached to every database connection via SQLAlchemy engine event listener.

1. `users`
2. `worker_profiles`
3. `complaints`
4. `complaint_photographs`
5. `image_verification_results`
6. `assignments`
7. `maintenance_progress_updates`
8. `repair_evidence`
9. `complaint_status_history`
10. `notifications`
11. `duplicate_complaint_matches`
12. `linked_complaint_reporters`
13. `related_infrastructure_issues`
14. `citizen_feedback`
15. `administrative_audit_logs`
16. `application_settings`

## 3. Server-Enforced Complaint Lifecycle

All status transitions are validated by `app/services/lifecycle.py`:

- Primary Flow: `Pending Review` -> `Approved` -> `Assigned` -> `Accepted` -> `In Progress` -> `Awaiting Verification` -> `Resolved`
- Branch States: `Rejected`, `Information Required`, `Returned for Correction`
- Every transition requires an authorized role and atomically records a row in `complaint_status_history`.

## 4. Security Baseline

- Private uploads stored in `instance/uploads/` (never served from `app/static/`).
- CSRF protection via `Flask-WTF` across all state-changing forms.
- Rate limiting via `Flask-Limiter` on authentication and submission routes.
- Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- Secrets loaded from `.env` via `python-dotenv`.
