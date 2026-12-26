# InfraGuard — Intelligent Duplicate Complaint Detection

## 1. Purpose

Citizens frequently report the same pothole or blocked storm drain multiple times. InfraGuard's backend duplicate detection engine (`backend/app/ml/duplicate_detector.py` and `backend/app/services/duplicate_service.py`) prevents redundant database records while avoiding false positives on genuinely different nearby issues.

## 2. Multi-Signal Detection Algorithm

A submission is flagged as a duplicate **only when ALL FOUR criteria are satisfied simultaneously**:

1. **Category Compatibility**: Exact match on normalized category (`road_repair`, `drainage`, or `other`). A pothole and a blocked drain at the exact same intersection will **never** block each other.
2. **Time Window**: Existing open/active complaint was created within the last **`DUPLICATE_WINDOW_DAYS`** (default: **30 days**). Rejected complaints are excluded.
3. **Geospatial Proximity (Haversine)**: Great-circle distance between submitted `(latitude, longitude)` and existing complaint coordinates is ≤ **`DUPLICATE_DISTANCE_METERS`** (default: **100 metres**). Candidate queries first apply a fast latitude/longitude bounding box using the `ix_complaints_geo` database index before computing exact Haversine distances.
4. **Text Description Similarity (TF-IDF Cosine)**: TF-IDF unigram + bigram vectorization (`ngram_range=(1, 2)`) with English stop-word removal computes cosine similarity between the combined title + description texts. Similarity must be ≥ **`DUPLICATE_SIMILARITY_THRESHOLD`** (default: **0.70 / 70%**).

> **Important Rule**: Geographic proximity alone **never** blocks a complaint. Two different problems on the same street are both accepted.

## 3. Pre-Submission Check & Race-Condition Protection

1. **Pre-Submission Check**: Before final submit, the Citizen reporting wizard calls `POST /api/v1/complaints/check-duplicate`. If a match is found, the UI displays a clear warning with the existing `complaint_code` (e.g., `IG-2026-00001`) and a direct link to track it.
2. **Authoritative Server Re-Check**: During `POST /api/v1/complaints/`, the backend always re-runs duplicate detection inside the database transaction before inserting a row. If a duplicate is detected (including concurrent submissions), the backend rejects creation with HTTP **`409 Conflict`**, returns the existing `complaint_code` and tracking URL, and records minimal audit metadata in `duplicate_detection_attempts` (without storing private personal information from the blocked attempt).

## 4. Configuration Thresholds

All thresholds are configurable via environment variables in `backend/.env`:

```env
DUPLICATE_DISTANCE_METERS=100.0
DUPLICATE_SIMILARITY_THRESHOLD=0.70
DUPLICATE_WINDOW_DAYS=30
```

## 5. Related Complaint Detection

In addition to blocking exact duplicates, InfraGuard surfaces **Related Complaints** (`GET /api/v1/complaints/<id>/related`) within a wider radius (e.g., multiple drainage failures on the same block) so administrators can spot systemic issues without automatically merging or deleting records.
