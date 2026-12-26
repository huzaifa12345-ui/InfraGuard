# InfraGuard Deployment Guide

## Production Database

Set `DATABASE_URL` to a PostgreSQL connection string in production:

```env
FLASK_ENV=production
DATABASE_URL=postgresql+psycopg://infraguard_user:STRONG_PASSWORD@db-host:5432/infraguard
SECRET_KEY=<generate-64-byte-hex-secret>
CORS_ORIGINS=https://your-frontend-domain.example
STORAGE_BACKEND=s3
```

## Running with Gunicorn (Linux)

```bash
gunicorn --workers 4 --bind 0.0.0.0:8000 deployment.wsgi:application
```

## Running Database Migrations

```bash
cd backend
flask --app run.py db upgrade
```
