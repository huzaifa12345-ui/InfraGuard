# InfraGuard — Project Overview

## 1. Introduction

**InfraGuard** is a full-stack civic infrastructure reporting and maintenance management web application built for reporting, tracking, assigning, repairing, and verifying road damage and drainage problems. It unifies three distinct user roles — **Citizens**, **Administrators**, and **Maintenance Workers** — around a single centralized relational database and versioned REST API.

## 2. Problem Statement

Municipal road defects (potholes, cracked asphalt, broken surfaces) and drainage failures (blocked storm drains, waterlogging, overflowing culverts, broken covers) are frequently reported through fragmented channels such as phone calls, paper registers, or unindexed social media posts. This causes:

- **Duplicate reports** for the same physical defect.
- **No transparent status tracking** for citizens after submitting a complaint.
- **Manual, untracked worker dispatch** with uneven workload distribution.
- **Unverified repairs** without before-and-after photographic evidence or an audit trail.

## 3. Project Objectives

1. Provide a simple, accessible multi-step web interface for citizens to submit road and drainage complaints with GPS/map coordinates and photographs.
2. Prevent redundant tickets using an automated backend **Duplicate Complaint Detection** engine combining geospatial proximity, TF-IDF description similarity, category matching, and a 30-day time window.
3. Assist administrators with a real **Scikit-learn TF-IDF + Logistic Regression** classifier and transparent rule-based priority suggestions.
4. Enact a strict, auditable **8-state complaint lifecycle** (`Pending` → `Approved` → `Assigned` → `In Progress` → `Work Submitted` → `Resolved`, plus `Rejected` and `Returned for Correction`) where only administrators can finalize `Resolved` status.
5. Equip field maintenance workers with a mobile-first dashboard to inspect locations, start work, upload after-repair evidence, and handle correction requests.
6. Deliver real-time database-backed analytics, interactive Leaflet/OpenStreetMap views, notifications, ReportLab PDF reports, and sanitized CSV exports.

## 4. User Roles Summary

| Role | Primary Responsibilities | Account Creation |
| --- | --- | --- |
| **Citizen** | Register, report road/drainage issues with location & photos, track complaint progress, view notifications, download complaint PDFs. | Public self-registration (`/register`) |
| **Administrator** | Review & approve/reject complaints, inspect duplicate alerts, manage worker accounts, assign tasks, verify repair evidence, view analytics/maps, export PDF/CSV reports. | CLI command (`flask --app run.py create-admin`); no public registration |
| **Maintenance Worker** | View assigned tasks on mobile, navigate to site, start work, upload after-repair evidence, resubmit returned tasks, track work history. | Created exclusively by Administrators |

## 5. Key Capabilities

- **Public Civic Website**: Architectural interactive 3D Smart City & Underground Drainage Cutaway (Three.js / React Three Fiber / Drei), live database-backed statistics, services showcase, process timeline, public-safe complaint tracking, FAQ, Contact form, and WhatsApp assistance.
- **Intelligent Backend**: Real `tfidf-logreg-v1.0` classifier, Haversine + TF-IDF duplicate detector, related complaint finder, and rule-based priority engine.
- **Security by Design**: Role-based access control (RBAC) enforced on every API route, Werkzeug password hashing, signed expiring bearer tokens with server-side revocation (`token_version`), private authorized image streaming, rate limiting, and audit logging.
