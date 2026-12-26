# InfraGuard — Administrator Guide

Administrators review citizen complaints, manage maintenance workers, assign repair jobs, verify completed work, and monitor municipal performance.

## Administrator Workflow

```mermaid
flowchart TD
    A["Admin Login (/login)"] --> B["Overview KPIs & Charts"]
    B --> C["Application Box (Pending Complaints)"]
    C --> D{"Review Photos, Map,\nML Category & Duplicates"}
    D -->|Invalid / Out of Scope| E["Reject (Reason Required)"]
    D -->|Valid| F["Approve & Set Priority"]
    F --> G["Assign Available Worker\n(Specialization & Workload Ranked)"]
    G --> H["Worker Completes & Submits Evidence"]
    H --> I["Verification Queue\n(Before vs After Photos)"]
    I -->|Needs Rework| J["Return for Correction\n(Remarks Required)"]
    I -->|Verified| K["Approve Work -> Resolved\n(Notifies Citizen & Worker)"]
```

## Key Modules

1. **Overview**: Real-time KPIs (total, pending, approved, assigned, in-progress, submitted, resolved, rejected, workers) and Recharts visualizations with date-range filtering.
2. **Application Box**: Searchable, filterable, paginated table of all complaints. Open any complaint to inspect citizen details, original photos, Leaflet map, ML classification suggestion, related complaints, and status history.
3. **Approve / Reject**: Approve valid complaints (setting priority and remarks) or reject invalid ones with a mandatory reason. Both actions are logged to `StatusHistory` and `AuditLog`.
4. **Duplicate Alerts**: Inspect blocked duplicate attempts with distance, similarity percentage, and matched Complaint ID.
5. **Worker Management**: Create maintenance worker accounts, edit specialization/availability, view active workload & task history, and activate/deactivate accounts (deactivation immediately revokes worker sessions).
6. **Assignments**: View approved complaints alongside recommended workers ranked by specialization, availability, and current workload. Confirm assignment to move the complaint to `Assigned`.
7. **Verification**: Review `Work Submitted` complaints with side-by-side original issue photos and worker repair evidence. Click **Approve & Resolve** to finalize `Resolved`, or **Return for Correction** with remarks.
8. **Infrastructure Map**: Interactive Leaflet map color-coded by category and status with click-through complaint previews.
9. **Analytics & Reports**: Download admin-only ReportLab PDFs (Monthly, Road Repair, Drainage, Worker Performance, Resolution) and filtered CSV exports.
10. **Settings**: Manage admin profile, change password, and inspect non-secret system thresholds.
