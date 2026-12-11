"""Generate all 7 editable Mermaid (.mmd) sources and crisp SVG exports for InfraGuard."""

from __future__ import annotations

from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent.parent / "docs" / "diagrams"
OUT_DIR.mkdir(parents=True, exist_ok=True)

DIAGRAMS = {
    "system_architecture": (
        "InfraGuard System Architecture",
        """flowchart LR
    Browser["Browser UI (Living City 3D / Leaflet / Bootstrap 5 / Chart.js)"] --> Waitress["Waitress WSGI Server (127.0.0.1:5000)"]
    Waitress --> Flask["Flask App Factory (CSRF / Limiter / CSP / Session Timeout)"]
    Flask --> BP_Pub["Public Blueprint (/, /track, /contact, /notifications, /files)"]
    Flask --> BP_Auth["Auth Blueprint (/auth/login/{role}, /register, /reset)"]
    Flask --> BP_Cit["Citizen Blueprint (/citizen/dashboard, 4-Step Wizard, PDF)"]
    Flask --> BP_Adm["Admin Blueprint (/admin/* 10 Command Center Views)"]
    Flask --> BP_Wrk["Worker Blueprint (/worker/dashboard, Tasks, Evidence)"]
    BP_Cit --> Services["Domain Services (Lifecycle, Duplicate, Image Verify, PDF, Audit)"]
    BP_Adm --> Services
    BP_Wrk --> Services
    Services --> ML["ML Layer (TF-IDF LogReg + MobileNetV3-Small Pipeline)"]
    Services --> DB[("SQLite DB (18 Tables, PRAGMA foreign_keys=ON)")]
    Services --> Files[("Private Uploads (instance/uploads/)")]
""",
        [
            ("Browser Client", "Living City 3D, Leaflet Map, Chart.js, Mobile Field UI", "#F1F8F5", "#087F5B"),
            ("Waitress WSGI + Flask Factory", "CSRF, Rate Limiter, CSP Headers, Role Auth, Session Timeout", "#EFF6FF", "#2563EB"),
            ("5 Role Blueprints", "Public | Auth | Citizen | Admin Command Center | Worker", "#FFFFFF", "#102C29"),
            ("Services & ML Layer", "Lifecycle State Machine, TF-IDF Classifier, MobileNetV3, Haversine, ReportLab", "#FEF3C7", "#D97706"),
            ("SQLite (18 Tables) + Private Storage", "PRAGMA foreign_keys=ON | instance/uploads/ (never /static)", "#102C29", "#087F5B"),
        ],
    ),
    "database_er": (
        "InfraGuard Normalized Database ER Overview (18 Tables)",
        """erDiagram
    USERS ||--o| WORKER_PROFILES : "has profile"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "requests"
    USERS ||--o{ COMPLAINTS : "reports"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ ADMINISTRATIVE_AUDIT_LOGS : "performs"
    COMPLAINTS ||--o{ COMPLAINT_PHOTOGRAPHS : "includes"
    COMPLAINT_PHOTOGRAPHS ||--o| IMAGE_VERIFICATION_RESULTS : "verified by"
    COMPLAINTS ||--o{ ASSIGNMENTS : "dispatched via"
    WORKER_PROFILES ||--o{ ASSIGNMENTS : "assigned to"
    COMPLAINTS ||--o{ MAINTENANCE_PROGRESS_UPDATES : "tracks"
    COMPLAINTS ||--o{ REPAIR_EVIDENCE : "documented by"
    COMPLAINTS ||--o{ COMPLAINT_STATUS_HISTORY : "audits"
    COMPLAINTS ||--o| CITIZEN_FEEDBACK : "rated by"
    COMPLAINTS ||--o{ DUPLICATE_COMPLAINT_MATCHES : "compared with"
    COMPLAINTS ||--o{ LINKED_COMPLAINT_REPORTERS : "followed by"
    COMPLAINTS ||--o{ RELATED_INFRASTRUCTURE_ISSUES : "clustered with"
""",
        [
            ("Identity & Security", "users | worker_profiles | password_reset_tokens | administrative_audit_logs", "#F1F8F5", "#087F5B"),
            ("Core Complaint & Evidence", "complaints | complaint_photographs | image_verification_results", "#EFF6FF", "#2563EB"),
            ("Maintenance Workflow", "assignments | maintenance_progress_updates | repair_evidence | complaint_status_history", "#FEF3C7", "#D97706"),
            ("Intelligence & Linking", "duplicate_complaint_matches | linked_complaint_reporters | related_infrastructure_issues", "#FFFFFF", "#102C29"),
            ("Engagement & Operations", "notifications | citizen_feedback | application_settings | support_inquiries", "#F1F8F5", "#087F5B"),
        ],
    ),
    "use_case": (
        "InfraGuard Role Use Case Overview",
        """flowchart LR
    Visitor((Public Visitor)) --> UC1[Explore 3D Living City & Issue Map]
    Visitor --> UC2[Track Complaint by Ref Code]
    Visitor --> UC3[Submit Support Inquiry]
    Citizen((Citizen)) --> UC4[4-Step Photo-First Report]
    Citizen --> UC5[Follow Duplicates & Track Status]
    Citizen --> UC6[Download PDF & Submit Feedback]
    Admin((Administrator)) --> UC7[Review, Approve, Reject, Set Priority]
    Admin --> UC8[Manage Workers & Assign Tasks]
    Admin --> UC9[Verify Before/After Evidence & Resolve]
    Admin --> UC10[Analytics, CSV/PDF Reports & Audit Logs]
    Worker((Field Worker)) --> UC11[Accept & Start Assigned Task]
    Worker --> UC12[Log Progress / Report Delay]
    Worker --> UC13[Upload Before & After Repair Evidence]
""",
        [
            ("Public Visitor", "Browse Living City 3D, Filtered Issue Map, Track by Reference, Contact Support", "#FFFFFF", "#64748B"),
            ("Citizen", "Register/Login, 4-Step Photo-First Report, Duplicate Linking, Notifications, PDF, Feedback", "#F1F8F5", "#087F5B"),
            ("Administrator", "10-Section Command Center: Triage, Worker Provisioning, Dispatch, Verification, Reports, Audit", "#EFF6FF", "#2563EB"),
            ("Field Worker", "Accept Task, Start Repair, Progress/Delay Logs, Before/After Evidence, Work History", "#FEF3C7", "#D97706"),
        ],
    ),
    "complaint_lifecycle": (
        "Server-Enforced Complaint Lifecycle State Machine",
        """stateDiagram-v2
    [*] --> PendingReview: Citizen Submits
    PendingReview --> Approved: Admin Approves
    PendingReview --> Rejected: Admin Rejects (Reason Required)
    PendingReview --> InformationRequired: Admin Requests Info
    InformationRequired --> PendingReview: Updated
    Approved --> Assigned: Admin Assigns Worker
    Assigned --> Accepted: Worker Accepts
    Accepted --> InProgress: Worker Starts Work
    InProgress --> AwaitingVerification: Worker Uploads Before+After Evidence
    AwaitingVerification --> Resolved: Admin Verifies & Approves
    AwaitingVerification --> ReturnedForCorrection: Admin Returns (Remarks Required)
    ReturnedForCorrection --> InProgress: Worker Resumes
    ReturnedForCorrection --> AwaitingVerification: Worker Resubmits Evidence
    Resolved --> [*]
    Rejected --> [*]
""",
        [
            ("1. Pending Review", "Initial state after Step 4 submit (Branches: Rejected | Information Required)", "#FEF3C7", "#D97706"),
            ("2. Approved -> Assigned", "Admin sets final priority & dispatches available worker", "#EFF6FF", "#2563EB"),
            ("3. Accepted -> In Progress", "Worker accepts dispatch, arrives on site, logs progress/delays", "#EFF6FF", "#2563EB"),
            ("4. Awaiting Verification", "Worker submits mandatory Before + After evidence (Branch: Returned for Correction)", "#FEF3C7", "#D97706"),
            ("5. Resolved (Final)", "Only Administrator can resolve; triggers citizen notification & feedback", "#F1F8F5", "#087F5B"),
        ],
    ),
    "activity_diagram": (
        "End-to-End Maintenance Activity Flow",
        """flowchart TD
    A[Citizen Uploads Photo] --> B[Server Security & ML Relevance Check]
    B -->|Relevant or Manual Review| C[Enter Category, Description & Map Pin]
    C --> D[Haversine + TF-IDF Duplicate Check]
    D -->|New Report| E[Save Complaint + Notify Admins]
    E --> F[Admin Approves & Assigns Worker]
    F --> G[Worker Accepts, Repairs & Uploads Before/After Photos]
    G --> H[Admin Compares Before/After Evidence]
    H -->|Approved| I[Mark Resolved + Notify Citizen & Followers]
    H -->|Needs Fix| J[Return for Correction -> Worker Revisits]
    J --> G
""",
        [
            ("Phase 1 — Citizen Submission", "Photo Upload -> Security/ML Check -> Details & Map -> Duplicate Check -> Save", "#F1F8F5", "#087F5B"),
            ("Phase 2 — Admin Triage & Dispatch", "Review Evidence -> Set Priority -> Rank Available Workers -> Assign Task", "#EFF6FF", "#2563EB"),
            ("Phase 3 — Field Execution", "Accept -> Start Work -> Progress/Delay Updates -> Before & After Evidence -> Submit", "#FEF3C7", "#D97706"),
            ("Phase 4 — Verification & Closure", "Admin Before/After Comparison -> Resolve (or Return for Correction) -> Citizen Feedback", "#F1F8F5", "#087F5B"),
        ],
    ),
    "sequence_diagram": (
        "Cross-Dashboard Interaction Sequence",
        """sequenceDiagram
    participant C as Citizen
    participant App as InfraGuard Backend
    participant A as Administrator
    participant W as Field Worker
    C->>App: POST Photo + Details + Location (Step 1-4)
    App-->>A: Create New Complaint Notification
    A->>App: Approve Complaint & Assign Worker
    App-->>W: Create Assignment Notification
    App-->>C: Notify Crew Assigned
    W->>App: Accept -> Start Work -> Upload Before/After -> Submit
    App-->>A: Create Verification Needed Notification
    A->>App: Approve Repair & Resolve
    App-->>C: Notify Resolved (Primary + Linked Followers)
    C->>App: Download PDF & Submit Feedback
""",
        [
            ("Citizen -> Backend", "Upload Photo, Verify, Save Complaint -> Notifies Admins", "#F1F8F5", "#087F5B"),
            ("Admin -> Backend", "Approve & Assign Available Worker -> Notifies Worker & Citizens", "#EFF6FF", "#2563EB"),
            ("Worker -> Backend", "Accept -> Start -> Before/After Evidence -> Submit -> Notifies Admins", "#FEF3C7", "#D97706"),
            ("Admin -> Backend -> Citizen", "Verify Repair -> Mark Resolved -> Notify Followers -> PDF & Feedback", "#F1F8F5", "#087F5B"),
        ],
    ),
    "ai_image_verification_workflow": (
        "AI Image Verification & Honest Fallback Workflow",
        """flowchart TD
    U[Citizen Uploads File] --> S1[Check Size <= 10MB & Magic Bytes via Pillow]
    S1 -->|Invalid / Bomb / Corrupt| ERR[Reject Upload (HTTP 400)]
    S1 -->|Valid JPG/PNG/WebP| S2[Strip EXIF & Store Privately in instance/uploads/]
    S2 --> M{Trained MobileNetV3 Checkpoint Installed?}
    M -->|No| MAN[Honest Service-Unavailable Notice -> Manual Review Opt-In]
    M -->|Yes| INF[CPU MobileNetV3-Small 5-Class Inference]
    INF -->|Relevant >= Threshold| OK[Proceed to Step 2 with Suggested Category]
    INF -->|Irrelevant >= Threshold| BLK[Block Progression: Request Road/Drainage Photo]
    INF -->|Uncertain| MAN
""",
        [
            ("1. Secure File Gate", "Size <= 10MB, Pillow verify() + decode, Decompression-Bomb pixel limit, EXIF strip", "#EFF6FF", "#2563EB"),
            ("2. Model Availability Check", "Checks ml/trained_models/image_relevance_mobilenetv3.pt on CPU", "#FFFFFF", "#102C29"),
            ("3a. Trained Model Path", "Relevant (>=0.72) -> Proceed | Irrelevant (>=0.70) -> Block | Uncertain -> Manual Review", "#F1F8F5", "#087F5B"),
            ("3b. Missing-Model Honest Path", "Never fakes AI verification -> Transparently offers Manual Administrative Review", "#FEF3C7", "#D97706"),
        ],
    ),
}


def render_svg(title: str, boxes: list[tuple[str, str, str, str]]) -> str:
    width = 860
    box_h = 66
    gap = 24
    pad_top = 68
    height = pad_top + len(boxes) * (box_h + gap) + 24

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" font-family="Inter, Segoe UI, sans-serif">',
        f'<rect width="{width}" height="{height}" rx="16" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>',
        f'<text x="36" y="42" font-size="20" font-weight="700" fill="#102C29">{title}</text>',
    ]
    for idx, (heading, desc, bg, border) in enumerate(boxes):
        y = pad_top + idx * (box_h + gap)
        text_color = "#FFFFFF" if bg == "#102C29" else "#102C29"
        sub_color = "#CBD5E1" if bg == "#102C29" else "#475569"
        parts.append(
            f'<rect x="36" y="{y}" width="{width - 72}" height="{box_h}" rx="12" fill="{bg}" stroke="{border}" stroke-width="2"/>'
        )
        parts.append(f'<text x="56" y="{y + 26}" font-size="14.5" font-weight="700" fill="{text_color}">{heading}</text>')
        parts.append(f'<text x="56" y="{y + 48}" font-size="12.5" fill="{sub_color}">{desc}</text>')
        if idx < len(boxes) - 1:
            ay1 = y + box_h
            ay2 = ay1 + gap
            cx = width // 2
            parts.append(f'<line x1="{cx}" y1="{ay1}" x2="{cx}" y2="{ay2 - 4}" stroke="#087F5B" stroke-width="2"/>')
            parts.append(f'<polygon points="{cx - 5},{ay2 - 7} {cx + 5},{ay2 - 7} {cx},{ay2}" fill="#087F5B"/>')

    parts.append("</svg>")
    return "\n".join(parts)


def main() -> None:
    for name, (title, mmd_src, boxes) in DIAGRAMS.items():
        (OUT_DIR / f"{name}.mmd").write_text(mmd_src.strip() + "\n", encoding="utf-8")
        (OUT_DIR / f"{name}.svg").write_text(render_svg(title, boxes), encoding="utf-8")
    print(f"Generated {len(DIAGRAMS)} Mermaid (.mmd) and SVG (.svg) diagrams in {OUT_DIR}")


if __name__ == "__main__":
    main()
