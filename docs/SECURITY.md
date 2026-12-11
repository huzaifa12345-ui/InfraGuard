# InfraGuard — Security Architecture & Controls

InfraGuard implements defense-in-depth web security controls across authentication, authorization, file storage, database access, and HTTP headers.

## 1. Authentication & Password Security
- **Hashing:** `scrypt` with unique per-password cryptographic salts (`app/models/user.py`). Plaintext passwords are never stored or logged.
- **Role Portals:** Separate `/auth/login/citizen`, `/auth/login/worker`, and `/auth/login/admin` endpoints reject mismatched roles with HTTP `403`.
- **Public Registration Hardening:** `/auth/register` hardcodes `role=UserRole.CITIZEN`, ignoring any manipulated POST role fields. Workers are created only by admins; initial admin is created only via `flask create-admin`.
- **Single-Use Password Reset Tokens:** Stored exclusively as SHA-256 hashes in `password_reset_tokens` with expiration and one-time invalidation (`used_at`).
- **Session Management:** `session.clear()` on login and logout, `HttpOnly`, `SameSite=Lax`, `Secure` when `HTTPS_ENABLED=true`, and server-side inactivity timeout (`/auth/session-expired`).

## 2. Authorization & Data Isolation
- Server-side role decorators (`@citizen_required`, `@worker_required`, `@admin_required`) protect every dashboard and mutation route.
- Object-level permission checks (`app/utils/permissions.py`) isolate complaints, assignments, and private file downloads (`/files/complaint-photo/<id>`, `/files/repair-evidence/<id>`).
- Worker views strictly strip citizen names, email addresses, and phone numbers.
- Public map endpoints round coordinates to 3 decimals (~110m) and expose zero citizen PII.

## 3. Input, Upload, Export & Transport Hardening
- **CSRF Protection:** `Flask-WTF` enabled globally across all state-changing forms and AJAX endpoints.
- **Rate Limiting:** `Flask-Limiter` protects login, registration, password reset, photo uploads, and public contact forms.
- **Upload Security:** Pillow `verify()` + full decode + decompression-bomb pixel limit (`IMAGE_MAX_DECODED_PIXELS`) + EXIF stripping + randomized filenames stored outside `app/static/`.
- **CSV Export Security:** All admin CSV cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` to neutralize spreadsheet formula injection.
- **HTTP Headers:** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` under HTTPS.
- **Honest Security Note:** Passing automated security tests verifies implemented boundaries, not absolute immunity. Always deploy behind TLS termination, rotate secrets, and monitor `administrative_audit_logs`.
