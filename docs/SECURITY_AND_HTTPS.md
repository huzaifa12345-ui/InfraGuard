# InfraGuard Security Controls & HTTPS Deployment Guidance

## 1. Initial Administrator Provisioning

InfraGuard never exposes a public registration page for Administrator or Worker accounts.
To provision the initial administrator securely via CLI or environment variables:

```powershell
$env:FLASK_APP = "run.py"
.venv\Scripts\python.exe -m flask create-admin
```

Or non-interactively via environment variables (`ADMIN_EMAIL`, `ADMIN_FULL_NAME`, `ADMIN_PASSWORD`).
Field Workers are created exclusively by authenticated Administrators inside the Admin Operations Console (`/admin/workers/create`).

## 2. Production Environment Variables

In production, configure `.env` (never commit `.env` to Git):

```env
FLASK_ENV=production
SECRET_KEY=<generate-at-least-64-random-hex-bytes>
HTTPS_ENABLED=true
SESSION_INACTIVITY_MINUTES=30
PASSWORD_RESET_TOKEN_MINUTES=20
MAIL_SERVER=smtp.example.org
MAIL_PORT=587
MAIL_USE_TLS=true
MAIL_USERNAME=postmaster@example.org
MAIL_PASSWORD=<smtp-secret>
MAIL_FROM=no-reply@example.org
```

## 3. HTTPS & Reverse Proxy Termination

Waitress serves WSGI over HTTP on `127.0.0.1:5000`. For any non-local deployment:

1. Place a TLS-terminating reverse proxy (Nginx, Caddy, or IIS with ARR) in front of Waitress.
2. Bind Waitress to `127.0.0.1` only so direct unencrypted external access is blocked.
3. Set `HTTPS_ENABLED=true` so InfraGuard enforces:
   - `SESSION_COOKIE_SECURE = True`
   - `REMEMBER_COOKIE_SECURE = True`
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
4. Keep `FLASK_ENV=production` (`DEBUG=False`).

## 4. Security Limitations & Ongoing Hygiene

Authentication and authorization controls reduce common web risks (broken access control, CSRF, session fixation, credential stuffing), but no single control makes an application "completely secure." Continue to:
- Rotate `SECRET_KEY` and SMTP credentials periodically.
- Keep Python packages updated against CVEs.
- Review `administrative_audit_logs` regularly.
- Run `pytest -v` after every route or model change.
