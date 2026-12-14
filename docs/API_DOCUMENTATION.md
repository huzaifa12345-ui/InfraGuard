# InfraGuard — API & Endpoint Documentation

All state-changing `POST` endpoints require a valid CSRF token (`csrf_token` form field or `X-CSRFToken` header).

## Public & Health Endpoints
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns JSON DB connectivity and SQLite `foreign_keys` pragma status. |
| `GET` | `/api/public/map-issues?group=all\|road\|drainage&status=...` | Public | Returns anonymized neighborhood-rounded complaint markers (`is_demo_record` flagged, zero citizen PII). |
| `GET` | `/track?ref=IG-YYYY-NNNN` | Public | Anonymized complaint status timeline lookup. |
| `POST` | `/contact` | Public (rate-limited) | Persists support inquiry to `support_inquiries`. |

## Authentication & Shared Authenticated Endpoints
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET/POST` | `/auth/register` | Public | Public Citizen registration only (role hardcoded `citizen`). |
| `GET/POST` | `/auth/login`, `/auth/login/{citizen\|worker\|admin}` | Public (10/min) | Role-locked authentication with `session.clear()`. |
| `POST` | `/auth/logout` | Authenticated | Clears session and logs audit event. |
| `GET/POST` | `/auth/forgot-password`, `/auth/reset-password/<token>` | Public | Expiring single-use SHA-256 hashed password reset tokens. |
| `GET/POST` | `/auth/profile`, `/auth/change-password` | Authenticated | Self-service profile & password management. |
| `GET` | `/notifications`, `/notifications/<id>/open`, `/api/notifications/unread` | Authenticated | Notification history, authorized record jump, and unread count JSON. |
| `GET` | `/files/complaint-photo/<id>`, `/files/repair-evidence/<id>` | Authenticated + RBAC | Private file serving (`Cache-Control: private, no-store`). |

## Citizen Endpoints (`@citizen_required`)
- `GET /citizen/dashboard`, `GET /citizen/complaints`, `GET /citizen/complaints/<id>`, `GET /citizen/complaints/<id>/pdf`
- `GET/POST /citizen/report/step-1` .. `step-4`, `GET /citizen/report/confirmation/<ref>`
- `POST /citizen/report/api/upload-photo` — Validates & stores draft photo, runs ML relevance check, returns JSON decision.
- `POST /citizen/report/api/suggest-category` — Runs TF-IDF + Logistic Regression classifier on citizen description.
- `POST /citizen/report/link-duplicate/<id>` — Links citizen (and optionally photo evidence) to existing nearby report.
- `POST /citizen/complaints/<id>/feedback` — Submits post-resolution 1–5 rating and comment.

## Administrator Endpoints (`@admin_required`)
- `GET /admin/dashboard`, `/admin/complaints`, `/admin/complaints/<id>`, `/admin/workers`, `/admin/assignments`, `/admin/verification`, `/admin/verification/<id>`, `/admin/map`, `/admin/analytics`, `/admin/reports`, `/admin/audit-logs`, `/admin/settings`
- `POST /admin/complaints/<id>/{approve\|reject\|request-info\|update-meta\|assign}`
- `POST /admin/duplicates/<match_id>/resolve`
- `POST /admin/workers/{create\|<id>/update\|<user_id>/toggle-active\|<user_id>/reset-credentials}`
- `POST /admin/verification/<id>/{approve\|return}`
- `GET /admin/reports/export?type=...&format=csv\|pdf`, `GET /admin/reports/complaint/<id>/pdf`

## Field Worker Endpoints (`@worker_required`)
- `GET /worker/dashboard`, `/worker/tasks/<assignment_id>`, `/worker/history`
- `POST /worker/availability`, `/worker/tasks/<id>/{accept\|start\|progress\|evidence/upload\|submit-completion}`
