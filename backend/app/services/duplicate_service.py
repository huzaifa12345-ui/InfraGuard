"""Intelligent duplicate complaint detection using geospatial proximity, TF-IDF similarity,
category compatibility, and configurable reporting time window.

Blocking requires ALL four criteria:
1. Compatible category (a nearby pothole and nearby blocked drain never conflict).
2. Within DUPLICATE_WINDOW_DAYS (default: 30 days).
3. Within DUPLICATE_DISTANCE_METERS (default: 100 metres).
4. Description TF-IDF cosine similarity >= DUPLICATE_SIMILARITY_THRESHOLD (default: 0.70).

Location proximity alone NEVER blocks a complaint.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from flask import current_app
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select

from extensions import db
from app.ml.geospatial import bounding_box_for_radius, haversine_distance_meters
from app.models.base import ComplaintStatus, utc_now
from app.models.complaint import Complaint, DuplicateDetectionAttempt
from app.services.notification_service import notify_active_admins
from app.utils.exceptions import ConflictError


def _get_thresholds() -> tuple[float, float, int]:
    distance_m = float(current_app.config.get("DUPLICATE_DISTANCE_METERS", 100.0))
    similarity_t = float(current_app.config.get("DUPLICATE_SIMILARITY_THRESHOLD", 0.70))
    window_days = int(current_app.config.get("DUPLICATE_WINDOW_DAYS", 30))
    return distance_m, similarity_t, window_days


def _fetch_nearby_candidates(
    category: str,
    latitude: float,
    longitude: float,
    distance_meters: float,
    window_days: int,
    exclude_complaint_id: int | None = None,
) -> list[tuple[Complaint, float]]:
    """Retrieve open complaints within bounding box, category, and time window, then filter by Haversine."""
    bbox = bounding_box_for_radius(latitude, longitude, distance_meters)
    cutoff = utc_now() - timedelta(days=window_days)

    stmt = (
        select(Complaint)
        .where(
            Complaint.category == category,
            Complaint.status.notin_([ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED]),
            Complaint.created_at >= cutoff,
            Complaint.latitude >= bbox.min_lat,
            Complaint.latitude <= bbox.max_lat,
            Complaint.longitude >= bbox.min_lng,
            Complaint.longitude <= bbox.max_lng,
        )
        .limit(200)
    )
    if exclude_complaint_id is not None:
        stmt = stmt.where(Complaint.id != exclude_complaint_id)

    rows = list(db.session.execute(stmt).scalars().all())
    nearby: list[tuple[Complaint, float]] = []
    for rec in rows:
        dist = haversine_distance_meters(latitude, longitude, float(rec.latitude), float(rec.longitude))
        if dist <= distance_meters:
            nearby.append((rec, round(dist, 2)))
    return nearby


def evaluate_duplicate_submission(
    title: str,
    description: str,
    category: str,
    latitude: float,
    longitude: float,
    exclude_complaint_id: int | None = None,
) -> dict[str, Any]:
    """Evaluate whether a submission duplicates an existing open complaint."""
    max_distance_m, sim_threshold, window_days = _get_thresholds()
    query_text = f"{(title or '').strip()} {(description or '').strip()}".strip()

    if not query_text:
        return {
            "is_duplicate": False,
            "matched_complaint_code": None,
            "matched_complaint_id": None,
            "matched_status": None,
            "matched_category": None,
            "text_similarity_score": 0.0,
            "similarity_percent": 0.0,
            "combined_score": 0.0,
            "geo_distance_meters": None,
            "threshold_used": sim_threshold,
            "tracking_url": None,
            "reason": None,
            "message": "No duplicate complaint detected.",
        }

    nearby = _fetch_nearby_candidates(
        category=category,
        latitude=latitude,
        longitude=longitude,
        distance_meters=max_distance_m,
        window_days=window_days,
        exclude_complaint_id=exclude_complaint_id,
    )
    if not nearby:
        return {
            "is_duplicate": False,
            "matched_complaint_code": None,
            "matched_complaint_id": None,
            "matched_status": None,
            "matched_category": None,
            "text_similarity_score": 0.0,
            "similarity_percent": 0.0,
            "combined_score": 0.0,
            "geo_distance_meters": None,
            "threshold_used": sim_threshold,
            "tracking_url": None,
            "reason": None,
            "message": "No duplicate complaint found within configured distance and time window.",
        }

    corpus = [query_text] + [f"{c.title} {c.description}" for c, _ in nearby]
    vectorizer = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2))
    try:
        matrix = vectorizer.fit_transform(corpus)
        similarities = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
    except ValueError:
        similarities = [0.0] * len(nearby)

    best_idx = 0
    best_sim = -1.0
    for idx, sim_val in enumerate(similarities):
        if float(sim_val) > best_sim:
            best_sim = float(sim_val)
            best_idx = idx

    matched_complaint, dist_m = nearby[best_idx]
    text_sim = round(max(0.0, best_sim), 4)
    sim_pct = round(text_sim * 100.0, 1)
    is_duplicate = (text_sim >= sim_threshold) and (dist_m <= max_distance_m)

    if is_duplicate:
        reason = (
            f"Matches open {matched_complaint.category.replace('_', ' ')} report "
            f"{matched_complaint.complaint_code} ({dist_m:.1f} m away, {sim_pct:.1f}% text similarity, "
            f"within {window_days} days)."
        )
        return {
            "is_duplicate": True,
            "matched_complaint_code": matched_complaint.complaint_code,
            "matched_complaint_id": matched_complaint.id,
            "matched_status": matched_complaint.status,
            "matched_category": matched_complaint.category,
            "text_similarity_score": text_sim,
            "similarity_percent": sim_pct,
            "combined_score": text_sim,
            "geo_distance_meters": dist_m,
            "threshold_used": sim_threshold,
            "tracking_url": f"/track?code={matched_complaint.complaint_code}",
            "reason": reason,
            "message": f"A similar open report ({matched_complaint.complaint_code}) already exists for this location.",
        }

    return {
        "is_duplicate": False,
        "matched_complaint_code": None,
        "matched_complaint_id": None,
        "matched_status": None,
        "matched_category": None,
        "text_similarity_score": text_sim,
        "similarity_percent": sim_pct,
        "combined_score": text_sim,
        "geo_distance_meters": dist_m,
        "threshold_used": sim_threshold,
        "tracking_url": None,
        "reason": None,
        "message": "Nearby report exists, but description similarity is below duplicate threshold.",
    }


def check_duplicate_candidate_for_submission(
    title: str,
    description: str,
    category: str,
    latitude: float,
    longitude: float,
    citizen_id: int | None = None,
) -> dict[str, Any]:
    """Pre-submission API check; logs minimal non-PII duplicate attempt when blocked."""
    result = evaluate_duplicate_submission(
        title=title,
        description=description,
        category=category,
        latitude=latitude,
        longitude=longitude,
    )
    if result["is_duplicate"]:
        attempt = DuplicateDetectionAttempt(
            source_complaint_id=None,
            matched_complaint_id=result["matched_complaint_id"],
            submitted_by_id=citizen_id,
            text_similarity_score=result["text_similarity_score"],
            geo_distance_meters=result["geo_distance_meters"],
            combined_score=result["combined_score"],
            threshold_used=result["threshold_used"],
            flagged_as_duplicate=True,
            resolution_decision="blocked_pre_submit",
        )
        db.session.add(attempt)
        notify_active_admins(
            title="Duplicate Complaint Blocked",
            message=f"A duplicate submission matching {result['matched_complaint_code']} was prevented.",
            notification_type="duplicate_alert",
            complaint_id=result["matched_complaint_id"],
        )
        db.session.commit()

    # Never expose internal DB ID to public/citizen caller
    public_result = {k: v for k, v in result.items() if k != "matched_complaint_id"}
    return public_result


def assert_not_duplicate_on_create(
    citizen_id: int,
    category: str,
    title: str,
    description: str,
    latitude: float,
    longitude: float,
) -> None:
    """Final transactional duplicate recheck during complaint creation to prevent race conditions."""
    result = evaluate_duplicate_submission(
        title=title,
        description=description,
        category=category,
        latitude=latitude,
        longitude=longitude,
    )
    if result["is_duplicate"]:
        attempt = DuplicateDetectionAttempt(
            source_complaint_id=None,
            matched_complaint_id=result["matched_complaint_id"],
            submitted_by_id=citizen_id,
            text_similarity_score=result["text_similarity_score"],
            geo_distance_meters=result["geo_distance_meters"],
            combined_score=result["combined_score"],
            threshold_used=result["threshold_used"],
            flagged_as_duplicate=True,
            resolution_decision="blocked_on_create",
        )
        db.session.add(attempt)
        db.session.commit()
        err = ConflictError(result["message"])
        err.code = "DUPLICATE_COMPLAINT"
        err.details = {
            "existing_complaint_id": result["matched_complaint_code"],
            "matched_category": result["matched_category"],
            "geo_distance_meters": result["geo_distance_meters"],
            "similarity_percent": result["similarity_percent"],
            "reason": result["reason"],
            "tracking_url": result["tracking_url"],
        }
        raise err
