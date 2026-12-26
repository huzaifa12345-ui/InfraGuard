# InfraGuard — Maintenance Worker Guide

The InfraGuard Worker Dashboard is built **mobile-first** for outdoor field operations on smartphones and tablets.

## Worker Workflow

```mermaid
flowchart LR
    A["Worker Login\n(Admin-Created Account)"] --> B["My Assigned Tasks"]
    B --> C["Open Task Detail\n(Photos + Map + Open in Maps)"]
    C --> D["Tap 'Start Work'\n(Status -> In Progress)"]
    D --> E["Perform On-Site Repair"]
    E --> F["Upload After-Repair Photos\n& Completion Notes"]
    F --> G["Submit for Verification\n(Status -> Work Submitted)"]
    G --> H{"Admin Verification"}
    H -->|Approved| I["Task Completed (Resolved)"]
    H -->|Returned| J["View Admin Remarks,\nAdd New Evidence & Resubmit"]
    J --> G
```

## Field Operations Guide

1. **Sign In**: Log in with the email and password provided by your Administrator. Workers cannot self-register and cannot access Citizen or Admin dashboards.
2. **Review Assigned Work**: The Overview highlights newly assigned tasks and any **Returned for Correction** items requiring immediate attention.
3. **Inspect Location & Issue**: Open a task to view the citizen's description, original photo, priority, admin remarks, and interactive Leaflet map. Tap **Open in Maps** to launch external navigation.
4. **Start Work**: Tap **Start Work** and confirm the dialog. The status updates to **In Progress** and notifies the Administrator.
5. **Submit Repair Evidence**:
   - Tap **Complete & Submit Work**.
   - Enter a description of the work performed and completion notes.
   - Upload clear **after-repair photographs** (drag-and-drop or mobile camera/gallery).
   - Review the before/after preview and tap **Submit for Verification**.
   - The status moves to **Work Submitted** — only an Administrator can mark a complaint **Resolved**.
6. **Handle Returned Tasks**: If an Administrator returns a task, read the correction remarks, inspect your previous submission (all prior evidence is preserved), add new photos/notes, and resubmit.
7. **Work History & Profile**: View completed tasks in **Work History**, check alerts in **Notifications**, and update your availability or password in **Profile**.
