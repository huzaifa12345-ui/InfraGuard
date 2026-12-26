# InfraGuard — Database Schema & Entity Relationship Diagram

InfraGuard uses **SQLAlchemy 2.0** with **Flask-Migrate (Alembic)** so the exact same schema runs on **SQLite** in local development (`backend/instance/infraguard.db`) and **PostgreSQL** in production (`DATABASE_URL`).

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ COMPLAINTS : submits
    USERS ||--o| WORKER_AVAILABILITY : has
    USERS ||--o{ WORKER_ASSIGNMENTS : assigned_to
    USERS ||--o{ WORKER_ASSIGNMENTS : assigned_by
    USERS ||--o{ REPAIR_EVIDENCE : submits
    USERS ||--o{ STATUS_HISTORY : changes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : performs

    COMPLAINTS ||--o{ COMPLAINT_IMAGES : has
    COMPLAINTS ||--o{ WORKER_ASSIGNMENTS : has
    COMPLAINTS ||--o{ STATUS_HISTORY : tracks
    COMPLAINTS ||--o{ REPAIR_EVIDENCE : has
    COMPLAINTS ||--o{ NOTIFICATIONS : triggers
    COMPLAINTS ||--o{ DUPLICATE_DETECTION_ATTEMPTS : matched_against

    USERS {
        int id PK
        string full_name
        string email UK
        string phone
        string password_hash
        string role "citizen | admin | worker"
        string account_status "active | inactive | suspended"
        int token_version
        string specialization
        datetime created_at
        datetime updated_at
    }

    COMPLAINTS {
        int id PK
        string complaint_code UK "IG-YYYY-00001"
        int citizen_id FK
        string category "road_repair | drainage | other"
        string issue_type
        string title
        text description
        float latitude
        float longitude
        string address
        string priority "low | medium | high | critical"
        string current_status
        string predicted_category
        float prediction_confidence
        datetime created_at
        datetime updated_at
    }

    COMPLAINT_IMAGES {
        int id PK
        int complaint_id FK
        string storage_key UK
        string file_url
        string image_type
        string mime_type
        int file_size_bytes
        datetime uploaded_at
    }

    WORKER_ASSIGNMENTS {
        int id PK
        int complaint_id FK
        int worker_id FK
        int assigned_by_admin_id FK
        string assignment_status
        text remarks
        datetime assigned_at
    }

    WORKER_AVAILABILITY {
        int id PK
        int worker_id FK UK
        string availability_status "available | busy | on_leave | unavailable"
        int active_workload
        int max_workload
        datetime updated_at
    }

    STATUS_HISTORY {
        int id PK
        int complaint_id FK
        string previous_status
        string new_status
        int changed_by_user_id FK
        text remarks
        datetime created_at
    }

    REPAIR_EVIDENCE {
        int id PK
        int complaint_id FK
        int worker_id FK
        text completion_description
        json image_references
        datetime submitted_at
    }

    NOTIFICATIONS {
        int id PK
        int recipient_id FK
        int related_complaint_id FK
        string notification_type
        text message
        boolean is_read
        datetime created_at
    }

    AUDIT_LOGS {
        int id PK
        int actor_user_id FK
        string action
        string entity_type
        string entity_id
        json metadata_json
        string ip_address
        datetime created_at
    }

    DUPLICATE_DETECTION_ATTEMPTS {
        int id PK
        int matched_complaint_id FK
        int attempted_by_user_id FK
        string category
        float distance_meters
        float similarity_score
        boolean was_blocked
        datetime created_at
    }
```

## 2. Tables & Purpose

| # | Table | Model File | Purpose |
| --- | --- | --- | --- |
| 1 | `users` | `app/models/user.py` | Citizens, administrators, and workers with hashed passwords, roles, specialization, and `token_version` for session revocation. |
| 2 | `complaints` | `app/models/complaint.py` | Core complaint records with unique `complaint_code` (`IG-YYYY-00001`), coordinates, status, priority, and ML predictions. |
| 3 | `complaint_sequences` | `app/models/complaint.py` | Atomic yearly counter table guaranteeing collision-free `IG-YYYY-NNNNN` IDs under concurrency. |
| 4 | `complaint_images` | `app/models/complaint_image.py` | Private file metadata (`storage_key`, MIME type, byte size) for citizen issue photographs. |
| 5 | `worker_assignments` | `app/models/worker.py` | Full history of worker assignments and reassignments with admin actor tracking. |
| 6 | `worker_availability` | `app/models/worker.py` | Real-time availability status (`available`, `busy`, `on_leave`, `unavailable`) and active workload counters. |
| 7 | `status_history` | `app/models/status_history.py` | Immutable timeline of every lifecycle state transition and remark. |
| 8 | `repair_evidence` | `app/models/repair_evidence.py` | Worker completion notes and after-repair photo references (preserved across resubmissions). |
| 9 | `notifications` | `app/models/notification.py` | Event-driven alerts for citizens, workers, and admins with read tracking. |
| 10 | `audit_logs` | `app/models/audit_log.py` | Security and administrative audit trail (excludes passwords and secrets). |
| 11 | `duplicate_detection_attempts` | `app/models/duplicate_attempt.py` | Minimal audit metadata for blocked duplicate attempts (no private citizen content retained). |
| 12 | `contact_inquiries` | `app/models/contact_inquiry.py` | Public contact form submissions (`INQ-NNNNN`). |

## 3. Performance Indexes

- `ix_complaints_status_created` on `(current_status, created_at)` — accelerates admin application box and dashboard filtering.
- `ix_complaints_geo` on `(latitude, longitude)` — accelerates geospatial bounding-box pre-filtering for duplicate detection and nearby complaint queries.
- `ix_complaints_category_status` on `(category, current_status)` — speeds up category analytics and map filters.
- Unique constraints on `users.email`, `complaints.complaint_code`, `worker_availability.worker_id`, and `complaint_images.storage_key`.
