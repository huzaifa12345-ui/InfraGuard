# InfraGuard — REST API Documentation

All backend endpoints are versioned under **`/api/v1/`** and return a consistent JSON envelope:

```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": { }
}
```

On errors, `success` is `false` with an `error` object (`code`, `message`, optional `details`) and standard HTTP status codes (`400`, `401`, `403`, `404`, `409`, `413`, `422`, `429`, `500`).

---

## 1. Health & Public Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Live API & database connectivity check (used by Render health checks). |
| `GET` | `/api/v1/analytics/public-stats` | Public | Live aggregate counts (total reports, resolved, ongoing, registered workers). |
| `GET` | `/api/v1/complaints/track/<complaint_code>` | Public | Public-safe status timeline (never exposes citizen PII or private photos). |
| `POST` | `/api/v1/contact` | Public | Submit a public contact inquiry (`INQ-NNNNN`). |

## 2. Authentication (`/api/v1/auth/`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Citizen-only self-registration (role forced to `citizen`). |
| `POST` | `/api/v1/auth/login` | Public | Authenticate citizen, admin, or worker; returns signed bearer token. |
| `POST` | `/api/v1/auth/logout` | Bearer | Increments `token_version` to immediately revoke active tokens. |
| `GET` | `/api/v1/auth/me` | Bearer | Return authenticated user's profile and role. |
| `PATCH` | `/api/v1/auth/profile` | Bearer | Update permitted profile fields (name, phone); role cannot be changed. |
| `POST` | `/api/v1/auth/change-password` | Bearer | Verify current password and set a new hashed password. |
| `POST` | `/api/v1/auth/password-reset/request` | Public | Initiate password reset token flow. |
| `POST` | `/api/v1/auth/password-reset/confirm` | Public | Confirm password reset with valid signed token. |

## 3. Complaints & Files (`/api/v1/complaints/`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/complaints/check-duplicate` | Citizen / Admin | Pre-submission geospatial + TF-IDF duplicate check. |
| `POST` | `/api/v1/complaints/` | Citizen | Create a complaint (multipart/form-data or JSON) with server-side duplicate re-check & ML classification. |
| `GET` | `/api/v1/complaints/` | Bearer | Paginated complaint list scoped by role (Citizen: own; Worker: assigned; Admin: all). |
| `GET` | `/api/v1/complaints/<id>` | Bearer | Full complaint detail (enforces ownership/assignment/admin RBAC). |
| `POST` | `/api/v1/complaints/<id>/images` | Citizen (owner) | Upload validated complaint photographs (JPEG/PNG/WEBP, max 10 MB). |
| `GET` | `/api/v1/complaints/files/<path:storage_key>` | Bearer | Authorized private image streaming for complaint & repair photos. |
| `GET` | `/api/v1/complaints/<id>/related` | Admin | Retrieve nearby/similar related complaints for human review. |

## 4. Admin Operations (`/api/v1/admin/`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/admin/complaints/<id>/approve` | Admin | Transition `Pending` → `Approved`, set priority and remarks. |
| `POST` | `/api/v1/admin/complaints/<id>/reject` | Admin | Transition `Pending` → `Rejected` (reason required). |
| `POST` | `/api/v1/admin/complaints/<id>/verify` | Admin | Approve (`Work Submitted` → `Resolved`) or return (`Returned for Correction`). |
| `GET` | `/api/v1/admin/duplicates` | Admin | List blocked duplicate attempt audit records. |
| `GET` | `/api/v1/admin/audit-logs` | Admin | Paginated security & administrative audit log. |
| `GET` | `/api/v1/admin/settings` | Admin | Non-secret system configuration and threshold info. |

## 5. Workers & Assignments (`/api/v1/workers/`, `/api/v1/assignments/`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/workers/` | Admin | List workers with specialization, availability, active & completed counts. |
| `POST` | `/api/v1/workers/` | Admin | Create a maintenance worker account. |
| `PATCH` | `/api/v1/workers/<id>` | Admin | Update worker details, specialization, or availability. |
| `POST` | `/api/v1/workers/<id>/activate` / `deactivate` | Admin | Activate or deactivate worker (deactivation revokes active tokens). |
| `GET` | `/api/v1/workers/recommended` | Admin | Rank suitable workers by specialization, availability, and active workload. |
| `GET` | `/api/v1/workers/me/overview` | Worker | Personal task statistics and availability status. |
| `PATCH` | `/api/v1/workers/me/availability` | Worker | Update own availability status. |
| `POST` | `/api/v1/assignments/` | Admin | Assign or reassign an approved complaint to an available worker. |
| `GET` | `/api/v1/assignments/` | Admin / Worker | View assignment history (workers see only their own). |
| `POST` | `/api/v1/assignments/<complaint_id>/start` | Worker | Transition `Assigned` / `Returned for Correction` → `In Progress`. |
| `POST` | `/api/v1/assignments/<complaint_id>/submit` | Worker | Upload after-repair evidence and transition → `Work Submitted`. |

## 6. Notifications, Analytics, ML & Reports

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notifications/` | Bearer | List user's notifications & unread count. |
| `PATCH` | `/api/v1/notifications/<id>/read` | Bearer | Mark a single notification as read. |
| `POST` | `/api/v1/notifications/read-all` | Bearer | Mark all user notifications as read. |
| `GET` | `/api/v1/analytics/overview` | Admin | Dashboard KPIs, category/status breakdown, monthly trends, worker workload. |
| `GET` | `/api/v1/ml/model-info` | Admin | Classifier version, accuracy metrics, and health status. |
| `POST` | `/api/v1/ml/classify` | Admin / Citizen | Run live TF-IDF + Logistic Regression classification on text. |
| `GET` | `/api/v1/reports/complaints/<id>/pdf` | Owner / Admin | Download individual complaint ReportLab PDF. |
| `GET` | `/api/v1/reports/complaints/pdf` | Admin | Download filtered complaint list PDF (`road`, `drainage`, `monthly`, `resolution`). |
| `GET` | `/api/v1/reports/workers/pdf` | Admin | Download worker performance & task PDF. |
| `GET` | `/api/v1/reports/complaints/csv` | Admin | Download filtered, formula-sanitized CSV export. |
