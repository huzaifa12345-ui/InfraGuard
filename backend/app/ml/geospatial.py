"""Geospatial utilities: Haversine distance and bounding-box index pre-filtering."""

from __future__ import annotations

import math
from dataclasses import dataclass

EARTH_RADIUS_METERS = 6_371_000.0


@dataclass(frozen=True)
class GeoBoundingBox:
    min_lat: float
    max_lat: float
    min_lng: float
    max_lng: float


def haversine_distance_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in meters between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_METERS * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def bounding_box_for_radius(lat: float, lng: float, radius_meters: float) -> GeoBoundingBox:
    """Compute a fast lat/lng bounding box so SQLAlchemy queries leverage ix_complaints_geo."""
    lat_delta = (radius_meters / EARTH_RADIUS_METERS) * (180.0 / math.pi)
    cos_lat = max(math.cos(math.radians(lat)), 1e-6)
    lng_delta = lat_delta / cos_lat
    return GeoBoundingBox(
        min_lat=max(-90.0, lat - lat_delta),
        max_lat=min(90.0, lat + lat_delta),
        min_lng=max(-180.0, lng - lng_delta),
        max_lng=min(180.0, lng + lng_delta),
    )
