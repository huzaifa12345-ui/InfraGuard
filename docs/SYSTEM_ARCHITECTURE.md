# InfraGuard — System & Deployment Architecture

## 1. High-Level System Architecture

InfraGuard follows a clean, decoupled **Client–Server Monorepo Architecture**. The React TypeScript Single-Page Application (SPA) communicates exclusively with the versioned Python Flask REST API (`/api/v1/*`) over HTTPS/JSON. The frontend never accesses the database directly.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Web & Mobile Browsers)"]
        PUB["Public Website & 3D Smart City"]
        CIT["Citizen Dashboard"]
        ADM["Admin Dashboard"]
        WRK["Worker Mobile Dashboard"]
    end

    subgraph Frontend["Frontend Application (React 18 + TypeScript + Vite)"]
        ROUTER["React Router v6 + Role Guards"]
        API_CLIENT["Centralized Axios API Client"]
        MAPS["Leaflet + OpenStreetMap"]
        CHARTS["Recharts Analytics"]
        THREE["Three.js / R3F 3D Hero"]
    end

    subgraph Backend["Backend Application (Python Flask REST API /api/v1)"]
        AUTH["Auth & RBAC Middleware"]
        ROUTES["Versioned Blueprints (11 Modules)"]
        SERVICES["Business Logic & Lifecycle Services"]
        ML["Scikit-learn Classifier & Duplicate Engine"]
        REPORTS["ReportLab PDF & CSV Exporter"]
        STORAGE["Storage Abstraction (Local / S3)"]
    end

    subgraph Data["Persistence Layer"]
        DB[("SQLAlchemy ORM\nSQLite (Dev) / PostgreSQL (Prod)")]
        OBJ[("Private Upload Storage\nLocal Disk (Dev) / S3 or R2 (Prod)")]
    end

    Clients --> ROUTER
    ROUTER --> API_CLIENT
    ROUTER --> MAPS
    ROUTER --> CHARTS
    ROUTER --> THREE
    API_CLIENT -->|"HTTPS JSON + Bearer Token"| AUTH
    AUTH --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> ML
    SERVICES --> REPORTS
    SERVICES --> STORAGE
    SERVICES --> DB
    STORAGE --> OBJ
```

---

## 2. Complaint Lifecycle Workflow

All status transitions pass through the centralized `transition_complaint_status()` service (`backend/app/services/complaint_service.py`), which enforces role rules, writes immutable `StatusHistory` and `AuditLog` entries, and triggers database notifications.

```mermaid
stateDiagram-v2
    [*] --> Pending: Citizen submits complaint
    Pending --> Approved: Admin approves
    Pending --> Rejected: Admin rejects (reason required)
    Approved --> Assigned: Admin assigns available worker
    Assigned --> In_Progress: Worker starts work
    In_Progress --> Work_Submitted: Worker uploads repair evidence
    Work_Submitted --> Resolved: Admin verifies & approves repair
    Work_Submitted --> Returned_for_Correction: Admin returns with remarks
    Returned_for_Correction --> In_Progress: Worker resumes repair
    Returned_for_Correction --> Work_Submitted: Worker resubmits new evidence
    Resolved --> [*]
    Rejected --> [*]
```

---

## 3. Production Cloud Deployment Architecture

```mermaid
flowchart LR
    USER["Citizens, Admins & Workers\n(Desktop & Mobile Browsers)"]
    GH["GitHub Repository\n(main branch)"]

    subgraph Vercel["Vercel (Frontend Hosting)"]
        FE["React Vite Static Build\n(SPA Rewrites via vercel.json)"]
    end

    subgraph Render["Render (Backend Hosting)"]
        API["Flask REST API\n(Gunicorn WSGI Server)"]
        PG[("Managed PostgreSQL\n(SSL Enabled)")]
    end

    subgraph ObjectStore["Persistent Object Storage"]
        S3[("AWS S3 / Cloudflare R2\nPrivate Bucket")]
    end

    GH -->|"Auto Deploy (frontend/)"| FE
    GH -->|"Auto Deploy (backend/)"| API
    USER -->|"HTTPS"| FE
    FE -->|"HTTPS /api/v1/* + CORS"| API
    API -->|"psycopg + SSL"| PG
    API -->|"boto3 (Authorized Proxy)"| S3
```

---

## 4. Directory Separation

- `frontend/`: React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Three.js + Leaflet + Recharts.
- `backend/`: Flask Application Factory (`app/__init__.py`), SQLAlchemy models (`app/models/`), versioned routes (`app/routes/`), services (`app/services/`), ML modules (`app/ml/`), storage backends (`app/storage/`), Alembic migrations (`migrations/`), and Pytest suite (`tests/`).
- `scripts/`: Windows 11 batch automation (`setup.bat`, `start.bat`, `stop.bat`, `reset_database.bat`).
- `deployment/`: Production WSGI entry point (`deployment/wsgi.py` and `backend/wsgi.py`), `frontend/vercel.json`, and `render.yaml`.
- `docs/`: Complete technical, user, installation, GitHub, and cloud deployment guides.
