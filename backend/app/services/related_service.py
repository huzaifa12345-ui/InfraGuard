"""Related complaint detection service (possible relationships for human admin review)."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select

from extensions import db
from app.ml.geospatial import bounding_box_for_radius, haversine_distance_meters
from app.models.base import utc_now
from app.models.complaint import Complaint


def find_related_complaints(
    complaint: Complaint,
    radius_meters: float = 500.0,
    window_days: int = 90,
    limit: int = 10,
) -> list[dict[str, Any]]:
    """Identify nearby/similar complaints as possible relationships for human review (never auto-merged)."""
    bbox = bounding_box_for_radius(float(complaint.latitude), float(complaint.longitude), radius_meters)
    cutoff = utc_now() - timedelta(days=window_days)

    candidates = list(
        db.session.execute(
            select(Complaint)
            .where(
                Complaint.id != complaint.id,
                Complaint.created_at >= cutoff,
                Complaint.latitude >= bbox.min_lat,
                Complaint.latitude <= bbox.max_lat,
                Complaint.longitude >= bbox.min_lng,
                Complaint.longitude <= bbox.max_lng,
            )
            .limit(100)
        )
        .scalars()
        .all()
    )

    within_radius: list[tuple[Complaint, float]] = []
    for other in candidates:
        dist = haversine_distance_meters(
            float(complaint.latitude),
            float(complaint.longitude),
            float(other.latitude),
            float(other.longitude),
        )
        if dist <= radius_meters:
            within_radius.append((other, round(dist, 1)))

    if not within_radius:
        return []

    corpus = [f"{complaint.title} {complaint.description}"] + [
        f"{other.title} {other.description}" for other, _ in within_radius
    ]
    vectorizer = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2))
    try:
        mat = vectorizer.fit_transform(corpus)
        sims = cosine_similarity(mat[0:1], mat[1:]).flatten()
    except ValueError:
        sims = [0.0] * len(within_radius)

    results: list[dict[str, Any]] = []
    for idx, (other, dist_m) in enumerate(within_radius):
        sim_pct = round(float(sims[idx]) * 100.0, 1)
        same_cat = other.category == complaint.category
        if same_cat or dist_m <= 200.0 or sim_pct >= 25.0:
            results.append(
                {
                    "complaint_code": other.complaint_code,
                    "title": other.title,
                    "category": other.category,
                    "status": other.status,
                    "location": other.address or other.ward_or_zone or "Pinned location",
                    "distance_meters": dist_m,
                    "similarity_percent": sim_pct,
                    "created_at": other.created_at.isoformat() if other.created_at else None,
                    "relationship_label": "Possible relationship — for human review (not auto-merged)",
                }
            )

    results.sort(key=lambda r: (r["distance_meters"], -r["similarity_percent"]))
    return results[:limit]
