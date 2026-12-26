# InfraGuard — Foundation Architecture & Developer Guide

## 1. System Overview

**InfraGuard** is a centralized civic infrastructure reporting and maintenance management platform supporting three distinct roles on a single relational database:

- **Citizen**: Submits geolocated road damage and drainage complaints with photos and tracks lifecycle status transitions.
- **Administrator**: Reviews and triages complaints, reviews ML duplicate candidates, manages field workers and availability, assigns repairs, verifies completion evidence, and generates analytics/PDF reports.
- **Worker**: Receives maintenance assignments, updates field work progress, and uploads post-repair photo evidence.

## 2. Monorepo Layout

```text
InfraGuard/
├── frontend/                  # React 18 + TypeScript (strict) + Vite 6 + Tailwind CSS + shadcn/ui
│   ├── src/
│   │   ├── assets/            # Static media assets
│   │   ├── components/
│   │   │   ├── common/        # Shared UI indicators & helpers
│   │   │   ├── layout/        # Navbar, Footer
│   │   │   ├── ui/            # shadcn/ui primitives (Button, Card, Badge)
│   │   │   ├── forms/         # React Hook Form + Zod form modules (ready for Phase 02+)
│   │   │   ├── maps/          # Leaflet + OpenStreetMap components (ready for Phase 02+)
│   │   │   └── charts/        # Recharts analytics components (ready for Phase 02+)
│   │   ├── pages/
│   │   │   ├── public/        # Public landing & live system status page
│   │   │   └── auth/          # Authentication routes
│   │   ├── dashboards/
│   │   │   ├── citizen/       # Citizen dashboard module shell
│   │   │   ├── admin/         # Administrator dashboard module shell
│   │   │   └── worker/        # Worker dashboard module shell
│   │   ├── layouts/           # PublicLayout, DashboardShellLayout
│   │   ├── hooks/             # Custom React hooks (useApiHealth)
│   │   ├── contexts/          # AuthContext
│   │   ├── services/          # Centralized Axios client & typed API services
│   │   ├── types/             # Strict TypeScript API contracts
│   │   ├── utils/             # cn(), typed env config
│   │   └── styles/            # Tailwind + shadcn CSS variables + Leaflet CSS
│   ├── .env.example
│   ├── components.json
│   ├── package.json
│   ├── tailwind.config.ts
│   ├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
│   └── vite.config.ts
├── backend/                   # Python Flask 3 + SQLAlchemy 2 + Alembic + ML + Storage
│   ├── app/
│   │   ├── models/            # 11 normalized SQLAlchemy tables across 4 domain modules
│   │   ├── routes/            # Versioned /api/v1/ blueprints
│   │   ├── services/          # Business logic services (auth, complaints, audit)
│   │   ├── schemas/           # Pydantic v2 request validation schemas
│   │   ├── middleware/        # Global error handler & signed bearer auth / RBAC guards
│   │   ├── utils/             # Response envelopes, ID generator, Pillow processor, ReportLab PDF
│   │   ├── ml/                # Scikit-learn TF-IDF + Haversine duplicate scoring engine
│   │   └── storage/           # StorageBackend abstraction (LocalStorageBackend, S3StorageBackend)
│   ├── migrations/            # Alembic / Flask-Migrate schema migration history
│   ├── tests/                 # Pytest foundation integration & unit test suite
│   ├── instance/              # Local SQLite database & local upload storage (gitignored)
│   ├── .env.example
│   ├── config.py              # Development / Testing / Production configuration classes
│   ├── extensions.py          # SQLAlchemy, Migrate, CORS, Limiter singletons
│   ├── pytest.ini
│   ├── requirements.txt
│   └── run.py
├── deployment/                # Production WSGI entrypoint & deployment notes
├── docs/                      # Architecture documentation
├── scripts/                   # Windows 11 setup.bat, start.bat, stop.bat
├── setup.bat / start.bat / stop.bat  # Root Windows 11 entrypoints
├── .gitignore
├── LICENSE
└── README.md
```

## 3. Relational Database Architecture

All 11 tables are managed through SQLAlchemy 2.x + Flask-Migrate (`render_as_batch=True` for SQLite compatibility and full PostgreSQL readiness):

| Table | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `users` | Citizens, Admins, and Workers | Unique `email`, unique `employee_code`, `CHECK` on `role`, indexes on `email`, `phone`, `role` |
| `complaint_sequences` | Per-year atomic counter for `IG-YYYY-NNNNN` | Primary key `year` |
| `complaints` | Core reported road/drainage issues | Unique `complaint_code`, FK `citizen_id`, self-FK `duplicate_of_id`, `CHECK` on category/severity/status/lat/lng, composite indexes `(status, severity)` and `(latitude, longitude)` |
| `complaint_images` | Citizen-uploaded complaint photos | FK `complaint_id` (`CASCADE`), unique `storage_key`, index on `image_hash` |
| `worker_availability` | Worker capacity, zone, shift & live status | Unique FK `worker_id` (`CASCADE`), `CHECK` constraints on status & assignment counts |
| `worker_assignments` | Admin-to-worker repair task assignments | FKs to `complaints`, `users` (`worker_id`, `assigned_by_id`), composite indexes `(worker_id, assignment_status)` and `(complaint_id, is_active)` |
| `status_history` | Immutable complaint status transition log | FK `complaint_id` (`CASCADE`), FK `changed_by_id` (`SET NULL`), indexed `created_at` |
| `repair_evidence` | Worker proof photos & admin verification | FKs to `worker_assignments`, `complaints`, `users`, unique `storage_key`, `CHECK` on `verification_status` |
| `notifications` | User alerts for status & assignment events | FK `user_id` (`CASCADE`), composite index `(user_id, is_read)` |
| `audit_logs` | Security and operational audit trail | FK `actor_id` (`SET NULL`), composite index `(entity_type, entity_id)`, JSON metadata |
| `duplicate_detection_attempts` | ML/geospatial duplicate scoring records | FKs to `complaints` (`source_complaint_id`, `matched_complaint_id`), indexed `flagged_as_duplicate` |

### Collision-Free Complaint ID Generation (`IG-2026-00001`)

`backend/app/utils/id_generator.py` uses the dedicated `complaint_sequences` table:
- **PostgreSQL**: Acquires a row-level lock (`SELECT ... FOR UPDATE`) on the year's sequence row within the active transaction.
- **SQLite**: Executes an atomic `UPDATE complaint_sequences SET last_number = last_number + 1 WHERE year = :year` with savepoint retry on first-of-year insert race.

### Switching from SQLite to PostgreSQL

No code changes are required. Set `DATABASE_URL` in `backend/.env`:

```env
DATABASE_URL=postgresql+psycopg://user:password@host:5432/infraguard
```

Then run `flask --app run.py db upgrade`.

## 4. Versioned REST API (`/api/v1/`)

All responses follow a consistent JSON envelope (`success`, `message`, `data`/`error`, `meta`).

| Prefix | Implemented Foundation Endpoints |
| --- | --- |
| `/api/v1/health` | `GET /api/v1/health` (API + live SQLite/PostgreSQL connectivity check) |
| `/api/v1/auth` | `POST /register`, `POST /login`, `GET /me`, `POST /logout` |
| `/api/v1/users` | `GET /`, `GET /<id>` (Admin RBAC) |
| `/api/v1/complaints` | `GET /`, `POST /` (Auth required, generates `IG-YYYY-NNNNN`), `GET /<complaint_code>` |
| `/api/v1/workers` | `GET /` (Admin RBAC), `GET /<id>/availability` (Admin/Worker RBAC) |
| `/api/v1/assignments` | `GET /` (Admin/Worker RBAC) |
| `/api/v1/notifications` | `GET /` (Auth required) |
| `/api/v1/admin` | `GET /overview` (Admin RBAC) |
| `/api/v1/analytics` | `GET /summary` (Live aggregate counts by status and category) |
| `/api/v1/reports` | `GET /status`, `GET /summary.pdf` (Live ReportLab PDF generation) |

## 5. Development Commands (Windows 11)

### One-Click Batch Scripts
- **First-time setup**: `setup.bat`
- **Start Flask + Vite**: `start.bat`
- **Stop both servers**: `stop.bat`

### Manual Commands

**Backend**:
```bat
cd backend
venv\Scripts\activate
flask --app run.py db upgrade
python run.py
```

**Backend Tests**:
```bat
cd backend
venv\Scripts\pytest.exe -v
```

**Frontend**:
```bat
cd frontend
npm run dev
```

**Frontend Type-Check & Build**:
```bat
cd frontend
npm run typecheck
npm run build
```

> **Port Conflict Note**: If ports `5000` or `5173` are already occupied by another service on your machine, update `PORT` in `backend/.env`, `VITE_API_BASE_URL` in `frontend/.env`, and optionally set `VITE_API_PROXY_TARGET` before running `npm run dev`. Vite is configured with `strictPort: false` so it automatically selects the next available port.
