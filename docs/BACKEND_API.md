# InfraGuard — Complete Secure Backend Architecture & API Reference

## 1. Architecture Overview

The Flask backend (`backend/`) uses the **Application Factory Pattern** (`app/__init__.py`) with clean separation across:
- `app/models/` — 11 SQLAlchemy 2.x relational models with foreign keys, check constraints, and indexes.
- `app/routes/` — Versioned `/api/v1/` Flask blueprints.
- `app/services/` — Reusable business logic (`auth_service`, `complaint_service`, `status_service`, `worker_service`, `duplicate_service`, `notification_service`, `storage_service`, `report_service`, `audit_service`).
- `app/schemas/` — Pydantic v2 request validation schemas.
- `app/middleware/` — Global JSON error handler + signed bearer token authentication & RBAC decorators.
- `app/storage/` — Storage abstraction (`LocalStorageBackend` for local dev, `S3StorageBackend` for production object storage).
- `app/ml/` — Scikit-learn TF-IDF + Haversine geospatial duplicate detector.
- `app/utils/` — Consistent response envelopes, collision-free `IG-YYYY-NNNNN` ID generator, Pillow image validator, ReportLab PDF engine.

## 2. Database Models & Relationships

| Model / Table | Key Fields | Relationships |
| --- | --- | --- |
| `User` (`users`) | `id`, `full_name`, `email` (unique), `phone`, `password_hash`, `role` (`citizen`/`admin`/`worker`), `is_active`, `token_version`, `department`, `employee_code` | 1:N `Complaint`, 1:1 `WorkerAvailability`, 1:N `WorkerAssignment`, 1:N `Notification` |
| `ComplaintSequence` (`complaint_sequences`) | `year` (PK), `last_number` | Atomic sequence backing `IG-YYYY-NNNNN` |
| `Complaint` (`complaints`) | `id`, `complaint_code` (unique), `citizen_id` (FK), `title`, `category` (`road_repair`/`drainage`/`other`), `issue_type`, `description`, `latitude`, `longitude`, `address`, `ward_or_zone`, `severity` (priority), `status` | N:1 `User`, 1:N `ComplaintImage`, 1:N `WorkerAssignment`, 1:N `StatusHistory`, 1:N `RepairEvidence` |
| `ComplaintImage` (`complaint_images`) | `id`, `complaint_id` (FK), `storage_key` (unique), `image_type`, `mime_type`, `file_size_bytes`, `width`, `height`, `image_hash`, `created_at` | N:1 `Complaint` |
| `WorkerAvailability` (`worker_availability`) | `worker_id` (unique FK), `availability_status`, `max_active_assignments`, `current_active_assignments`, `service_zone`, `specialization`, `updated_at` | 1:1 `User` |
| `WorkerAssignment` (`worker_assignments`) | `id`, `complaint_id` (FK), `worker_id` (FK), `assigned_by_id` (FK), `assignment_status`, `instructions`, `due_date`, `is_active`, timestamps | N:1 `Complaint`, N:1 `User`, 1:N `RepairEvidence` |
| `StatusHistory` (`status_history`) | `id`, `complaint_id` (FK), `previous_status`, `new_status`, `changed_by_id` (FK), `remarks`, `created_at` | N:1 `Complaint` |
| `RepairEvidence` (`repair_evidence`) | `id`, `assignment_id` (FK), `complaint_id` (FK), `submitted_by_id` (FK), `storage_key`, `notes`, `verification_status`, `verified_by_id` (FK), `verified_at` | N:1 `WorkerAssignment`, N:1 `Complaint` |
| `Notification` (`notifications`) | `id`, `user_id` (FK), `complaint_id` (FK), `title`, `message`, `notification_type`, `is_read`, `read_at`, `created_at` | N:1 `User` |
| `AuditLog` (`audit_logs`) | `id`, `actor_id` (FK), `action`, `entity_type`, `entity_id`, `ip_address`, `user_agent`, `metadata_json`, `created_at` | Immutable security & operational trail (no secrets logged) |
| `DuplicateDetectionAttempt` (`duplicate_detection_attempts`) | `source_complaint_id`, `matched_complaint_id`, `text_similarity_score`, `geo_distance_meters`, `combined_score`, `flagged_as_duplicate` | Links to `Complaint` |

## 3. Authentication & Security Architecture

- **Citizen Registration**: Public (`POST /api/v1/auth/register`) — strictly assigns `role="citizen"`.
- **Worker Accounts**: Created exclusively by Administrators (`POST /api/v1/workers`).
- **Initial Admin Account**: Created via one-time Flask CLI command (no public admin registration):
  ```bat
  cd backend
  venv\Scripts\flask.exe --app run.py create-admin --name "Primary Admin" --email "admin@infraguard.local" --password "StrongPassword123!"
  ```
- **Session Revocation**: Signed `itsdangerous.URLSafeTimedSerializer` bearer tokens embed `user_id`, `role`, and `token_version`. Logging out, changing/resetting a password, or deactivating an account increments `token_version`, immediately invalidating all previously issued tokens (`401 Unauthorized`).
- **Rate Limiting**: Flask-Limiter protects `/auth/login` (`10/min; 30/hr`), `/auth/register` (`10/hr`), `/auth/password-reset/*`, and `/contact`.
- **Password Reset**: `POST /api/v1/auth/password-reset/request` + `POST /api/v1/auth/password-reset/confirm`. In production, integrate an email/SMS provider; for local dev/testing only, `ALLOW_DEV_RESET_TOKEN_RESPONSE=true` returns `dev_reset_token`.

## 4. Role-Based Access Control & Complaint Lifecycle

Centralized in `app/services/status_service.py`:
- `pending` -> `approved` (Admin) | `rejected` (Admin)
- `approved` -> `assigned` (Admin) | `rejected` (Admin)
- `assigned` -> `in_progress` (Assigned Worker) | `assigned` (Admin reassignment)
- `in_progress` -> `work_submitted` (Assigned Worker)
- `work_submitted` -> `resolved` (**Admin ONLY**) | `returned_for_correction` (**Admin ONLY**)
- `returned_for_correction` -> `in_progress` / `work_submitted` (Assigned Worker) | `assigned` (Admin)

Workers can **never** approve, reject, or resolve complaints. Every protected endpoint enforces both role and resource ownership server-side.

## 5. Complete API Routes (`/api/v1/`)

| Domain | Method & Path | Access |
| --- | --- | --- |
| Health | `GET /api/v1/health` | Public |
| Auth | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/password-reset/request`, `POST /api/v1/auth/password-reset/confirm` | Public (Rate-limited) |
| Auth | `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/logout` | Authenticated |
| Complaints | `GET /api/v1/complaints/track/<code>` | Public (Privacy-safe) |
| Complaints | `GET /api/v1/complaints`, `GET /api/v1/complaints/<code>`, `POST /api/v1/complaints/<code>/images`, `GET /api/v1/complaints/<code>/images/<id>/file` | Authenticated (Ownership-scoped) |
| Complaints | `POST /api/v1/complaints` | Citizen |
| Complaints | `POST /api/v1/complaints/<code>/review`, `POST /api/v1/complaints/<code>/verify` | Admin |
| Workers | `GET /api/v1/workers`, `POST /api/v1/workers`, `PATCH /api/v1/workers/<id>`, `PATCH /api/v1/workers/<id>/status` | Admin |
| Workers | `GET /api/v1/workers/<id>/availability`, `PATCH /api/v1/workers/<id>/availability` | Admin or Self Worker |
| Assignments | `GET /api/v1/assignments` | Admin or Worker (own) |
| Assignments | `POST /api/v1/assignments`, `POST /api/v1/assignments/<id>/reassign`, `GET /api/v1/assignments/history/<code>` | Admin |
| Assignments | `POST /api/v1/assignments/<id>/start`, `POST /api/v1/assignments/<id>/submit-work` | Assigned Worker |
| Evidence | `GET /api/v1/assignments/<id>/evidence/<ev_id>/file` | Admin, Assigned Worker, or Owner Citizen |
| Notifications | `GET /api/v1/notifications`, `GET /api/v1/notifications/<id>`, `PATCH /api/v1/notifications/<id>/read`, `POST /api/v1/notifications/read-all` | Authenticated (Self) |
| Analytics | `GET /api/v1/analytics/public-stats`, `GET /api/v1/analytics/summary` | Public |
| Contact | `POST /api/v1/contact` | Public (Rate-limited) |
| Reports | `GET /api/v1/reports/complaints/<code>.pdf` | Admin, Assigned Worker, or Owner Citizen |
| Reports | `GET /api/v1/reports/workers/<id>.pdf` | Admin or Self Worker |
| Reports | `GET /api/v1/reports/complaints.pdf`, `GET /api/v1/reports/monthly.pdf`, `GET /api/v1/reports/categories.pdf`, `GET /api/v1/reports/complaints.csv`, `GET /api/v1/reports/summary.pdf` | Admin |

## 6. Database Migration Commands

```bat
cd backend
venv\Scripts\flask.exe --app run.py db migrate -m "Describe schema change"
venv\Scripts\flask.exe --app run.py db upgrade
```
