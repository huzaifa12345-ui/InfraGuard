# InfraGuard — Intelligent Road and Drainage Issue Reporting, Monitoring and Maintenance System

**Tagline:** *Report. Repair. Rebuild.*  
**Design Concept:** *Living City*

> **Academic Disclosure:** InfraGuard is a university Web Technology project built to professional civic technology standards. It is **not** an officially affiliated municipal or government service. Seeded records are fictional demonstration data.

## Quick Start (Windows — One-Click)

1. Double-click **`setup.bat`** (creates `.venv`, installs dependencies, generates a random local `SECRET_KEY`, runs migrations, validates ML models, and optionally seeds demo accounts).
2. Double-click **`start.bat`** (starts Waitress on `http://127.0.0.1:5000`, verifies `/health`, and opens your browser).

## Fictional Demonstration Accounts (Development Mode Only)

| Role | Sign-In Portal | Email | Password |
| :--- | :--- | :--- | :--- |
| **Citizen** | `/auth/login/citizen` | `citizen@infraguard.demo` | `CitizenDemo#2026` |
| **Field Worker** | `/auth/login/worker` | `worker1@infraguard.demo` | `WorkerDemo#2026` |
| **Administrator** | `/auth/login/admin` | `admin@infraguard.demo` | `AdminDemo#2026` |

*(Provisioned via `.venv\Scripts\python.exe scripts\seed_demo.py`. Refuses to execute when `FLASK_ENV=production`.)*

## Documentation Index

- [Installation Guide](docs/INSTALLATION.md)
- [Citizen User Manual](docs/USER_MANUAL.md)
- [Administrator Guide](docs/ADMIN_GUIDE.md)
- [Field Worker Guide](docs/WORKER_GUIDE.md)
- [Security Architecture](docs/SECURITY.md) & [HTTPS Guidance](docs/SECURITY_AND_HTTPS.md)
- [System Architecture](docs/ARCHITECTURE.md) & [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Model Card](docs/MODEL_CARD.md), [Dataset Sources](docs/DATASET_SOURCES.md), & [Model Evaluation](docs/MODEL_EVALUATION.md)
- [Test Report](docs/TEST_REPORT.md) & [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Deployment Guide](docs/DEPLOYMENT.md) & [Asset Licenses](ASSET_LICENSES.md)
- **Diagrams:** `docs/diagrams/` (7 editable `.mmd` sources + `.svg` exports)
- **Screenshots:** `docs/screenshots/` (actual rendered application captures)

## Running the Automated Test Suite

```powershell
.venv\Scripts\python.exe -m pytest -v
```
