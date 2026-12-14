# InfraGuard — Field Worker Guide

## 1. Signing In & Availability
- Field worker accounts are created exclusively by administrators. Sign in at `/auth/login/worker` (demo account: `worker1@infraguard.demo` / `WorkerDemo#2026`).
- Update your availability (`Available`, `Busy`, `Off Duty`) from the Worker Home header. Going `Off Duty` is blocked while a repair is actively `In Progress`.

## 2. Completing an Assigned Maintenance Task
1. Open an assigned task card from **My Tasks** (`/worker/dashboard`).
2. Review the reference code, priority, category, location map, **Open Turn-by-Turn Directions** link, original defect photos, and administrator instructions.
3. Tap **Accept Task** (`Assigned → Accepted`).
4. On arrival at the site, tap **Start Work** (`Accepted → In Progress`).
5. Log **Progress Updates** or **Report Delay** (with optional estimated completion date and progress photo) as work proceeds.
6. Upload both a **Before-Repair** photo and an **After-Repair** photo (camera capture or gallery upload, up to 10 MB; if connectivity drops outdoors, tap **Retry Failed Upload**).
7. Enter completion notes and tap **Submit Completed Work for Verification** (`In Progress → Awaiting Verification`). Only an administrator can verify evidence and mark a complaint **Resolved**.

## 3. Returned Tasks & Work History
- If an administrator returns a task (`Returned for Correction`), review the yellow **Administrator Correction Instructions** banner, perform additional work, upload updated after-repair evidence (prior evidence is preserved), and resubmit.
- Review completed assignments anytime under **Work History** (`/worker/history`).
