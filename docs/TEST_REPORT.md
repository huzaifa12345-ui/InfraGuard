# InfraGuard — Automated & Browser Test Report

> All results below are actual observed outcomes executed against the InfraGuard codebase (`Python 3.12.10`, `pytest 8.3.5`, live Waitress WSGI server on `http://127.0.0.1:5000`, and live Chromium browser inspection). No results are fabricated.

## 1. Automated Pytest Suite Summary

- **Command:** `.venv\Scripts\python.exe -m pytest -v`
- **Outcome:** **33 passed, 0 failed** (`57.01s`)

| Test Module | Tests | Status | Verified Capabilities |
| :--- | :---: | :---: | :--- |
| `tests/test_foundation.py` | 5 | **PASS** | 16+ normalized tables, `PRAGMA foreign_keys=ON`, orphan FK rejection, server-enforced lifecycle state machine, public/health/map/legal/tracker routes, registration & RBAC |
| `tests/test_security.py` | 12 | **PASS** | Cross-role isolation (Citizen/Worker/Admin), role-portal mismatch rejection (`403`), unauthenticated redirects, unassigned worker task denial, zero citizen PII in worker views, private complaint isolation + linked-reporter access, privilege-escalation resistance on registration, CSRF rejection (`400`), `scrypt` hashing, protected private file downloads, single-use reset tokens, session inactivity timeout, CSP & security headers |
| `tests/test_citizen_experience.py` | 3 | **PASS** | Spoofed file rejection, honest missing-model manual-review gate, full 4-step wizard, server-side idempotency, ReportLab PDF export, post-resolution feedback, duplicate linking |
| `tests/test_ml_pipeline.py` | 5 | **PASS** | Real trained TF-IDF + Logistic Regression classifier & Step 2 API, honest missing-model behavior, decompression-bomb pixel limit & corrupted file rejection, relevant/irrelevant decision routing, SHA-256 dataset deduplication & leak-free `GroupShuffleSplit`, Haversine + TF-IDF duplicate thresholds & nearby related/recurring issue detection |
| `tests/test_admin_command_center.py` | 2 | **PASS** | All 10 admin sidebar sections RBAC-locked, complaint approval/rejection/category/priority, duplicate confirm/dismiss, worker creation & availability guard, transactional reassignment, repair verification & return-for-correction, CSV formula-injection neutralization, PDF export, settings persistence & audit logging |
| `tests/test_worker_dashboard.py` | 1 | **PASS** | Full `Assigned → Accepted → In Progress → Awaiting Verification` progression, state-skip prevention, delay reporting, before+after evidence requirement, returned-task history preservation, filterable work history, active-task Off-Duty guard, immediate access loss upon deactivation |
| `tests/test_full_lifecycle_integration.py` | 2 | **PASS** | Complete 20-step Citizen → Admin → Worker → Admin → Citizen lifecycle over shared SQLite DB, linked-citizen follower notifications, authorized notification navigation, support inbox persistence (`support_inquiries`), confirmed duplicate non-inflation in resolved stats |
| `tests/test_submission_e2e.py` | 3 | **PASS** | File-backed SQLite persistence across full app restart, oversized upload rejection & branded 404 page without stack traces, production mode refusal in `seed_demo.py` |

## 2. Live Browser & Responsive Verification Summary

- **Target:** Live Waitress server at `http://127.0.0.1:5000`
- **Viewports Tested:** `320×640`, `360×740`, `390×844`, `430×932`, `768×1024`, `1024×768`, `1280×800`, `1440×900`, `1920×1080`
- **Observed Results:**
  - `0` horizontal overflow across all 9 viewport widths.
  - `0` JavaScript console errors and `0` failed HTTP requests (`>= 400`).
  - All 3 Three.js scenes (`living-city-hero.js`, `underground-drainage-3d.js`, `lifecycle-repair-3d.js`) rendered visible `<canvas>` elements with working Pause/Resume, Surface/Underground, and Lifecycle Next controls.
  - Public Issue Map loaded live SQLite records and toggled cleanly to Accessible List View.
  - Complete 5-column footer, Citizen Dashboard & Step 1 photo-first wizard, Admin Command Center (10 KPIs, collapsible sidebar, 4 Chart.js canvases + summary table), and Mobile Field Worker Dashboard all verified live.
  - Minor issues found during the audit (1280px navbar wrapping, native select double arrow, 44px mobile touch targets, chart ARIA labels & headroom) were fixed and regression-tested (`33/33` passing).
