# InfraGuard — Administrator Guide

## 1. Accessing the Command Center
- Sign in at `/auth/login/admin` using an administrator account created via `flask create-admin` (or demo account `admin@infraguard.demo` / `AdminDemo#2026` in development mode only).

## 2. Sidebar Sections
1. **Overview (`/admin/dashboard`):** Live database metrics across all lifecycle stages, urgent issues, worker workload bars, pending verifications, and nearby related-issue insights.
2. **Complaints (`/admin/complaints`):** Search, sort, paginate, and filter by category, priority, status, date range, location, worker, duplicate alerts, and AI verification decision. On each complaint detail page: Approve, Reject (mandatory reason), Request More Information, update Category/Priority (`Critical`, `High`, `Medium`, `Low`), and Confirm/Dismiss duplicates.
3. **Workers (`/admin/workers`):** Provision new worker accounts, update specialization/zone/capacity/availability (`Available`, `Busy`, `Off Duty`, `Inactive`), deactivate/activate accounts, and issue single-use credential reset tokens.
4. **Assignments (`/admin/assignments`):** Dispatch approved complaints using specialization/zone/capacity-ranked worker suggestions. Reassigning automatically closes the prior active assignment to prevent conflicts.
5. **Verification (`/admin/verification`):** Review `Awaiting Verification` complaints using the side-by-side **Before & After** photographic comparison. Choose **Approve & Mark Resolved** or **Return for Correction** (mandatory explanatory remarks).
6. **Issue Map (`/admin/map`):** Full operational Leaflet map linking directly to complaint reviews.
7. **Analytics (`/admin/analytics`):** Interactive Chart.js dashboards with date filters and accessible HTML table alternatives.
8. **Reports (`/admin/reports`):** Export formula-injection-safe CSVs and ReportLab PDFs for complaints, assignments, maintenance history, categories, and individual complaint dossiers.
9. **Audit Logs (`/admin/audit-logs`):** Immutable record of administrative actions (never logs passwords or secrets).
10. **Settings (`/admin/settings`):** Update persisted `ApplicationSetting` thresholds and review messages submitted to the **Public Support Inbox**.
