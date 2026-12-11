# InfraGuard — Deployment Guide

## Local Windows Serving (University Demonstration)
Use `setup.bat` once, then `start.bat`. Waitress serves the WSGI application (`run.py`) on `http://127.0.0.1:5000` with 4 worker threads.

## Production Deployment Checklist
1. **Environment Configuration (`.env`):**
   - Set `FLASK_ENV=production` (`DEBUG=False` enforced automatically).
   - Set `DEMO_MODE=false` (never run `scripts/seed_demo.py` in production — it refuses to execute under `FLASK_ENV=production`).
   - Generate a high-entropy `SECRET_KEY` (64+ hex characters).
   - Set `HTTPS_ENABLED=true` so `SESSION_COOKIE_SECURE`, `REMEMBER_COOKIE_SECURE`, and `Strict-Transport-Security` are enabled.
   - Configure `MAIL_SERVER`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` for password reset delivery.
2. **Initial Administrator Provisioning:**
   ```powershell
   $env:FLASK_APP = "run.py"
   .venv\Scripts\python.exe -m flask create-admin
   ```
3. **Reverse Proxy & TLS Termination:**
   - Bind Waitress to `127.0.0.1:5000` behind Nginx, Caddy, or IIS ARR terminating HTTPS (TLS 1.2+).
   - Forward `X-Forwarded-For` and `X-Forwarded-Proto`.
4. **Database & Backups:**
   - Run `flask db upgrade` before starting new releases.
   - Back up `instance/database/infraguard.db` and `instance/uploads/` regularly, or point `DATABASE_URL` to PostgreSQL for multi-instance scale.
5. **Optional Image Relevance Classifier:**
   - Train `ml/trained_models/image_relevance_mobilenetv3.pt` using `.venv\Scripts\python.exe ml\image_classifier\train.py --data-dir ml\datasets\image_relevance` and set `IMAGE_RELEVANT_THRESHOLD` / `IMAGE_IRRELEVANT_THRESHOLD` in `.env`.
