"""Geospatial Haversine + TF-IDF Cosine Similarity duplicate & related-issue detection."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from flask import current_app

from app.models.complaint import Complaint
from app.models.constants import ComplaintStatus

DRAINAGE_KEYWORDS = ("drain", "manhole", "waterlog", "flood", "gutter", "grate", "sewer")


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance between two WGS84 coordinates in meters."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _is_drainage_category(category: str) -> bool:
    low = (category or "").lower()
    return any(k in low for k in DRAINAGE_KEYWORDS)


def tfidf_cosine_similarity(text_a: str, text_b: str) -> float:
    """Compute TF-IDF cosine similarity (0.0..1.0) using Scikit-learn."""
    clean_a = (text_a or "").strip()
    clean_b = (text_b or "").strip()
    if not clean_a or not clean_b:
        return 0.0

    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    try:
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
        matrix = vectorizer.fit_transform([clean_a, clean_b])
        score = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
        return round(max(0.0, min(1.0, score)), 4)
    except ValueError:
        return 0.0


def find_potential_duplicates(
    latitude: float,
    longitude: float,
    category: str,
    description: str,
    radius_meters: float | None = None,
    min_text_similarity: float | None = None,
    time_window_days: int | None = None,
) -> list[dict]:
    """Detect possible unresolved duplicate complaints using distance, category, text, and time.

    Defaults from config:
    - Geographic distance: 100 meters
    - Text similarity: 70% (0.70)
    - Time window: 30 days

    Does NOT automatically assume all nearby issues are duplicates: requires
    both proximity AND either high TF-IDF text similarity (>= threshold) or
    exact same category within very close range (<= 40m) with moderate text overlap.
    """
    radius = (
        float(radius_meters)
        if radius_meters is not None
        else float(current_app.config.get("DUPLICATE_MAX_DISTANCE_METERS", 100.0))
    )
    text_thresh = (
        float(min_text_similarity)
        if min_text_similarity is not None
        else float(current_app.config.get("DUPLICATE_MIN_TEXT_SIMILARITY", 0.70))
    )
    window_days = (
        int(time_window_days)
        if time_window_days is not None
        else int(current_app.config.get("DUPLICATE_TIME_WINDOW_DAYS", 30))
    )

    cutoff = datetime.now(timezone.utc) - timedelta(days=window_days)
    active_complaints = Complaint.query.filter(
        Complaint.status.in_(ComplaintStatus.ACTIVE_STATES)
    ).all()

    matches: list[dict] = []
    for existing in active_complaints:
        created = existing.created_at
        if created is not None:
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if created < cutoff:
                continue

        dist = haversine_meters(latitude, longitude, existing.latitude, existing.longitude)
        if dist > radius:
            continue

        same_category = (existing.category or "").strip().lower() == (category or "").strip().lower()
        sim = tfidf_cosine_similarity(
            description, f"{existing.title} {existing.description}"
        )

        # Conservative duplicate criteria: never assume every nearby issue is a duplicate
        is_strong_text_match = sim >= text_thresh
        is_close_same_category = same_category and dist <= min(40.0, radius) and sim >= 0.35

        if is_strong_text_match or is_close_same_category:
            matches.append(
                {
                    "complaint_id": existing.id,
                    "reference_code": existing.reference_code,
                    "title": existing.title,
                    "category": existing.category,
                    "status": existing.status,
                    "address_text": existing.address_text,
                    "distance_meters": round(dist, 1),
                    "similarity_score": round(sim, 2),
                    "same_category": same_category,
                }
            )

    matches.sort(key=lambda m: (-m["similarity_score"], m["distance_meters"]))
    return matches[:5]


def find_nearby_related_issues(
    radius_meters: float | None = None,
) -> dict[str, list[dict]]:
    """Detect nearby cross-domain (Road + Drainage) clusters and recurring post-repair damage.

    Never asserts a causal relationship solely from geographic proximity.
    Distinguishes recurring damage after a Resolved complaint from unresolved duplicates.
    """
    radius = (
        float(radius_meters)
        if radius_meters is not None
        else float(current_app.config.get("RELATED_ISSUE_RADIUS_METERS", 120.0))
    )

    all_complaints = Complaint.query.order_by(Complaint.created_at.desc()).limit(200).all()
    active = [c for c in all_complaints if c.status in ComplaintStatus.ACTIVE_STATES]
    resolved = [c for c in all_complaints if c.status == ComplaintStatus.RESOLVED]

    combined_inspection: list[dict] = []
    seen_pairs: set[tuple[int, int]] = set()

    for i, c1 in enumerate(active):
        for c2 in active[i + 1 :]:
            if _is_drainage_category(c1.category) == _is_drainage_category(c2.category):
                continue
            dist = haversine_meters(c1.latitude, c1.longitude, c2.latitude, c2.longitude)
            if dist <= radius:
                pair_key = (min(c1.id, c2.id), max(c1.id, c2.id))
                if pair_key not in seen_pairs:
                    seen_pairs.add(pair_key)
                    combined_inspection.append(
                        {
                            "primary_ref": c1.reference_code,
                            "primary_category": c1.category,
                            "related_ref": c2.reference_code,
                            "related_category": c2.category,
                            "distance_meters": round(dist, 1),
                            "recommendation": (
                                "Nearby road and drainage reports may warrant a combined field "
                                "inspection (proximity alone does not establish causation)."
                            ),
                        }
                    )

    recurring_damage: list[dict] = []
    for act in active:
        for res in resolved:
            if (act.category or "").lower() != (res.category or "").lower():
                continue
            dist = haversine_meters(act.latitude, act.longitude, res.latitude, res.longitude)
            if dist <= radius:
                recurring_damage.append(
                    {
                        "active_ref": act.reference_code,
                        "previous_resolved_ref": res.reference_code,
                        "category": act.category,
                        "distance_meters": round(dist, 1),
                        "note": (
                            "New report near a previously resolved repair of the same category — "
                            "review for recurring infrastructure wear rather than an active duplicate."
                        ),
                    }
                )
                break

    return {
        "combined_inspection": combined_inspection[:8],
        "recurring_damage": recurring_damage[:8],
    }
