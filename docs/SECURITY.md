# InfraGuard — Security Architecture & Controls

InfraGuard enforces defense-in-depth security controls across authentication, authorization, input validation, file handling, and deployment configuration.

## 1. Authentication & Session Security
- **Password Hashing**: Salted Werkzeug `scrypt` / PBKDF2 hashes; plaintext passwords are never stored, logged, or returned in API responses.
- **Signed Expiring Tokens**: `itsdangerous.URLSafeTimedSerializer` bearer tokens with configurable TTL (`AUTH_TOKEN_MAX_AGE_SECONDS`, default 24 h).
- **Immediate Revocation**: `users.token_version` increments on logout, password change, and account deactivation, immediately invalidating old tokens.
- **Login Rate Limiting**: Enforced via `Flask-Limiter` on `/api/v1/auth/login` and global API endpoints.

## 2. Role-Based Access Control (RBAC) & Ownership Checks
- Every protected route validates the bearer token, active account status, user role, and resource ownership on the **server** — never relying on frontend hiding.
- Citizens can access only their own complaints and private photos.
- Workers can access only tasks assigned to them and are strictly blocked (`403 Forbidden`) from resolving complaints themselves.
- Admins have exclusive access to approval, rejection, worker provisioning, assignment, verification, duplicate alerts, analytics, and bulk reports.

## 3. Input Validation & Injection Prevention
- **SQL Injection**: All database queries use SQLAlchemy parameterized ORM statements — zero raw string-interpolated SQL.
- **Request Validation**: Pydantic schemas validate payload types, lengths, coordinates, and enums before business logic runs.
- **XSS & HTTP Security Headers**: React escapes rendered text by default; Flask attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` on API responses.
- **CSV Formula Injection**: Exported CSV cells beginning with `=`, `+`, `-`, or `@` are neutralized with a leading `'` prefix.

## 4. Private File Upload Security
- **Content Verification**: Uploaded files are verified with Pillow (`Image.verify()`) to confirm real JPEG, PNG, or WEBP content — mismatched extensions, empty files, corrupted bytes, and files > 10 MB are rejected (`413` / `422`).
- **Path Traversal Protection**: Filenames are sanitized with `secure_filename` + UUID prefixes; `LocalStorageBackend` rejects any resolved path outside the upload root.
- **Authorized Streaming**: Private complaint and repair photos are **not** served from a public static directory; they are streamed through `/api/v1/complaints/files/<storage_key>` after verifying user authorization.

## 5. Production Guardrails
`ProductionConfig.validate()` (`backend/config.py`) refuses to boot the server in production if:
- `SECRET_KEY` is missing, shorter than 24 characters, or uses a placeholder prefix (`change-me`, `dev-only`).
- `DATABASE_URL` is missing or points to SQLite.
- `CORS_ORIGINS` contains a wildcard (`*`).
- `DEBUG` is always `False` in production; unhandled exceptions return sanitized JSON without stack traces.
