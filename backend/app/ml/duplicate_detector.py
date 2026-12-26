"""Scikit-learn TF-IDF + geospatial duplicate complaint scoring foundation."""

from __future__ import annotations

import math
from dataclasses import dataclass

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@dataclass(frozen=True)
class DuplicateCandidate:
    complaint_id: int
    text: str
    latitude: float
    longitude: float


@dataclass(frozen=True)
class DuplicateMatchResult:
    matched_complaint_id: int
    text_similarity_score: float
    geo_distance_meters: float
    combined_score: float
    is_duplicate: bool


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in meters between two WGS84 coordinates."""
    earth_radius_m = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * earth_radius_m * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def evaluate_duplicate_candidates(
    query_text: str,
    query_lat: float,
    query_lon: float,
    candidates: list[DuplicateCandidate],
    max_radius_meters: float = 150.0,
    threshold: float = 0.75,
) -> DuplicateMatchResult | None:
    """Score candidate complaints using TF-IDF cosine similarity and proximity."""
    if not candidates or not query_text.strip():
        return None

    corpus = [query_text] + [c.text for c in candidates]
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
    matrix = vectorizer.fit_transform(corpus)
    similarities = cosine_similarity(matrix[0:1], matrix[1:]).flatten()

    best_result: DuplicateMatchResult | None = None
    for idx, candidate in enumerate(candidates):
        distance_m = haversine_meters(query_lat, query_lon, candidate.latitude, candidate.longitude)
        geo_score = max(0.0, 1.0 - (distance_m / max_radius_meters))
        text_score = float(similarities[idx])
        combined = round((0.6 * text_score) + (0.4 * geo_score), 4)

        result = DuplicateMatchResult(
            matched_complaint_id=candidate.complaint_id,
            text_similarity_score=round(text_score, 4),
            geo_distance_meters=round(distance_m, 2),
            combined_score=combined,
            is_duplicate=(combined >= threshold and distance_m <= max_radius_meters),
        )
        if best_result is None or result.combined_score > best_result.combined_score:
            best_result = result

    return best_result
