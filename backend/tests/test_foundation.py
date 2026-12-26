"""Foundation test suite verifying health, auth, complaint IDs, ML, and public endpoints."""

from __future__ import annotations

import pytest

from app import create_app
from app.ml.duplicate_detector import DuplicateCandidate, evaluate_duplicate_candidates
from extensions import db


@pytest.fixture()
def client():
    app = create_app("testing")
    with app.app_context():
        db.create_all()
        yield app.test_client()
        db.session.remove()
        db.drop_all()


def test_health_endpoint(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "healthy"
    assert body["data"]["database"]["status"] == "connected"
    assert body["data"]["database"]["dialect"] == "sqlite"


def test_auth_and_complaint_id_sequence(client):
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ayesha Citizen",
            "email": "ayesha@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg_res.status_code == 201
    token = reg_res.get_json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.get_json()["data"]["user"]["email"] == "ayesha@example.com"

    c1 = client.post(
        "/api/v1/complaints",
        headers=headers,
        json={
            "title": "Deep pothole near Main Boulevard",
            "description": "Large pothole causing traffic slowdown and vehicle damage.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
            "address": "Main Boulevard, Sector C",
        },
    )
    assert c1.status_code == 201
    code1 = c1.get_json()["data"]["complaint_code"]
    assert code1.startswith("IG-") and code1.endswith("-00001")
    assert c1.get_json()["data"]["status"] == "pending"

    c2 = client.post(
        "/api/v1/complaints",
        headers=headers,
        json={
            "title": "Blocked roadside storm drain",
            "description": "Storm drain completely blocked with debris causing waterlogging.",
            "category": "drainage",
            "issue_type": "blocked_drain",
            "priority": "medium",
            "latitude": 31.5210,
            "longitude": 74.3590,
        },
    )
    assert c2.status_code == 201
    assert c2.get_json()["data"]["complaint_code"].endswith("-00002")


def test_duplicate_detector_ml_foundation():
    match = evaluate_duplicate_candidates(
        query_text="Large pothole on Main Boulevard near intersection",
        query_lat=31.5204,
        query_lon=74.3587,
        candidates=[
            DuplicateCandidate(
                complaint_id=101,
                text="Large pothole on Main Boulevard near intersection",
                latitude=31.52045,
                longitude=74.35875,
            )
        ],
    )
    assert match is not None
    assert match.matched_complaint_id == 101
    assert match.is_duplicate is True


def test_public_stats_tracking_and_contact(client):
    stats_res = client.get("/api/v1/analytics/public-stats")
    assert stats_res.status_code == 200
    assert stats_res.get_json()["data"] == {
        "total_reports": 0,
        "resolved_issues": 0,
        "ongoing_work": 0,
        "registered_workers": 0,
    }

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Bilal Citizen",
            "email": "bilal@example.com",
            "password": "StrongPassword123!",
        },
    )
    token = reg.get_json()["data"]["access_token"]
    created = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Broken storm drain cover",
            "description": "Damaged iron drainage grate near corner bus stop.",
            "category": "drainage",
            "issue_type": "broken_manhole",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
            "ward_or_zone": "Zone 4",
        },
    )
    code = created.get_json()["data"]["complaint_code"]

    track_res = client.get(f"/api/v1/complaints/track/{code}")
    assert track_res.status_code == 200
    tracked = track_res.get_json()["data"]
    assert tracked["complaint_code"] == code
    assert tracked["status"] == "pending"
    assert "citizen_id" not in tracked
    assert "email" not in tracked

    assert client.get("/api/v1/complaints/track/IG-2026-99999").status_code == 404

    contact_res = client.post(
        "/api/v1/contact",
        json={
            "full_name": "Sana Tariq",
            "email": "sana@example.com",
            "subject": "Drainage inquiry",
            "message": "How do I report recurring rainwater accumulation in Sector F?",
        },
    )
    assert contact_res.status_code == 201
    assert contact_res.get_json()["data"]["received"] is True
