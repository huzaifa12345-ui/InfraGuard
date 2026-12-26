"""Comprehensive tests for InfraGuard AI/ML classification, duplicate detection, geospatial,
related complaints, priority suggestions, and concurrency protection."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

import pytest

from app import create_app
from app.ml.classifier_service import clear_classifier_cache, predict_complaint_category
from app.ml.geospatial import haversine_distance_meters
from app.models.base import UserRole, utc_now
from app.models.complaint import Complaint
from app.models.user import User
from app.services.priority_service import suggest_complaint_priority
from extensions import db


@pytest.fixture()
def env_clients():
    app = create_app("testing")
    with app.app_context():
        db.create_all()
        admin = User(
            full_name="ML Admin",
            email="mladmin@example.com",
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        admin.set_password("AdminPass123!")
        db.session.add(admin)
        db.session.commit()
        client = app.test_client()

        admin_tok = client.post(
            "/api/v1/auth/login",
            json={"email": "mladmin@example.com", "password": "AdminPass123!"},
        ).get_json()["data"]["access_token"]

        c1_tok = client.post(
            "/api/v1/auth/register",
            json={"full_name": "Citizen A", "email": "ca@example.com", "password": "Password123!"},
        ).get_json()["data"]["access_token"]

        c2_tok = client.post(
            "/api/v1/auth/register",
            json={"full_name": "Citizen B", "email": "cb@example.com", "password": "Password123!"},
        ).get_json()["data"]["access_token"]

        yield (
            app,
            client,
            {"Authorization": f"Bearer {admin_tok}"},
            {"Authorization": f"Bearer {c1_tok}"},
            {"Authorization": f"Bearer {c2_tok}"},
        )
        db.session.remove()
        db.drop_all()


def test_ml_classifier_predictions_uncertainty_and_missing_model(env_clients):
    _, client, admin_h, c1_h, _ = env_clients

    # 1. Road repair classification
    res_road = client.post(
        "/api/v1/ml/classify",
        headers=c1_h,
        json={
            "title": "Deep pothole on Main Boulevard",
            "description": "Large asphalt pothole damaging car tires near signal.",
            "category": "road_repair",
            "issue_type": "pothole",
        },
    )
    assert res_road.status_code == 200
    cls_road = res_road.get_json()["data"]["classification"]
    assert cls_road["available"] is True
    assert cls_road["predicted_category"] == "road_repair"
    assert cls_road["model_version"] == "tfidf-logreg-v1.0"

    # 2. Drainage classification
    res_drain = client.post(
        "/api/v1/ml/classify",
        headers=c1_h,
        json={
            "title": "Blocked storm drain",
            "description": "Clogged roadside storm drain causing heavy waterlogging and sewage overflow.",
            "category": "drainage",
            "issue_type": "blocked_drain",
        },
    )
    assert res_drain.status_code == 200
    assert res_drain.get_json()["data"]["classification"]["predicted_category"] == "drainage"

    # 3. Uncertain/ambiguous text triggers needs_admin_review without failing
    uncertain = predict_complaint_category("xyzzy qqq unusual unclear note", confidence_threshold=0.75)
    assert uncertain["is_uncertain"] is True
    assert uncertain["needs_admin_review"] is True

    # 4. Graceful error handling when model file is unavailable
    clear_classifier_cache()
    missing = predict_complaint_category("pothole on road", model_path=Path("nonexistent_model.joblib"))
    assert missing["available"] is False
    assert missing["needs_admin_review"] is True
    clear_classifier_cache()

    # 5. Admin model-info endpoint returns real evaluation report
    info = client.get("/api/v1/ml/model-info", headers=admin_h)
    assert info.status_code == 200
    assert info.get_json()["data"]["evaluation_report"]["accuracy"] > 0.70


def test_duplicate_detection_scenarios_and_geospatial(env_clients):
    app, client, admin_h, c1_h, c2_h = env_clients

    # Verify Haversine sanity (approx 111m per 0.001 degree latitude)
    dist = haversine_distance_meters(31.5204, 74.3587, 31.5214, 74.3587)
    assert 105.0 <= dist <= 116.0

    # Seed primary road complaint
    r1 = client.post(
        "/api/v1/complaints",
        headers=c1_h,
        json={
            "title": "Deep pothole near Central School gate",
            "description": "Dangerous deep asphalt pothole near Central School gate causing traffic slowdown.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
            "ward_or_zone": "Zone 4",
        },
    )
    assert r1.status_code == 201
    code1 = r1.get_json()["data"]["complaint_code"]

    # Scenario A: Exact duplicate by another citizen within 100m -> BLOCKED (pre-submit & on create)
    dup_pre = client.post(
        "/api/v1/complaints/check-duplicate",
        headers=c2_h,
        json={
            "title": "Deep pothole near Central School gate",
            "description": "Dangerous deep asphalt pothole near Central School gate causing traffic slowdown.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "medium",
            "latitude": 31.52045,
            "longitude": 74.35875,
        },
    )
    assert dup_pre.status_code == 200
    dup_data = dup_pre.get_json()["data"]
    assert dup_data["is_duplicate"] is True
    assert dup_data["matched_complaint_code"] == code1
    assert dup_data["tracking_url"] == f"/track?code={code1}"

    # Direct POST create also blocks (concurrency protection) and creates no second record
    dup_create = client.post(
        "/api/v1/complaints",
        headers=c2_h,
        json={
            "title": "Deep pothole near Central School gate",
            "description": "Dangerous deep asphalt pothole near Central School gate causing traffic slowdown.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "medium",
            "latitude": 31.52045,
            "longitude": 74.35875,
        },
    )
    assert dup_create.status_code == 409
    assert dup_create.get_json()["error"]["code"] == "DUPLICATE_COMPLAINT"

    # Scenario B: Different category at EXACT same coordinates (drainage vs road_repair) -> ALLOWED
    diff_cat = client.post(
        "/api/v1/complaints",
        headers=c2_h,
        json={
            "title": "Blocked storm drain near Central School gate",
            "description": "Roadside storm drain clogged with plastic waste causing standing rainwater.",
            "category": "drainage",
            "issue_type": "blocked_drain",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
            "ward_or_zone": "Zone 4",
        },
    )
    assert diff_cat.status_code == 201

    # Scenario C: Nearby DIFFERENT issue in SAME category (location alone must NEVER block!) -> ALLOWED
    nearby_diff = client.post(
        "/api/v1/complaints",
        headers=c2_h,
        json={
            "title": "Broken speed breaker with exposed iron bars",
            "description": "Concrete speed bump shattered completely with sharp metal spikes sticking up.",
            "category": "road_repair",
            "issue_type": "damaged_surface",
            "priority": "high",
            "latitude": 31.52042,
            "longitude": 74.35871,
        },
    )
    assert nearby_diff.status_code == 201

    # Scenario D: Missing coordinates -> 422 validation error
    missing_coords = client.post(
        "/api/v1/complaints",
        headers=c2_h,
        json={
            "title": "Road crack without location",
            "description": "Longitudinal crack along residential street without coordinates.",
            "category": "road_repair",
            "issue_type": "road_crack",
        },
    )
    assert missing_coords.status_code == 422

    # Scenario E: Complaint outside 30-day window -> NOT blocked
    with app.app_context():
        old_c = db.session.query(Complaint).filter_by(complaint_code=code1).one()
        old_c.created_at = utc_now() - timedelta(days=35)
        db.session.commit()

    after_window = client.post(
        "/api/v1/complaints/check-duplicate",
        headers=c2_h,
        json={
            "title": "Deep pothole near Central School gate",
            "description": "Dangerous deep asphalt pothole near Central School gate causing traffic slowdown.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "medium",
            "latitude": 31.5204,
            "longitude": 74.3587,
        },
    )
    assert after_window.status_code == 200
    assert after_window.get_json()["data"]["is_duplicate"] is False

    # Scenario F: Admin detail includes real ML classification, priority suggestion, and related complaints
    admin_detail = client.get(f"/api/v1/complaints/{code1}", headers=admin_h)
    assert admin_detail.status_code == 200
    detail_data = admin_detail.get_json()["data"]
    assert detail_data["ml_classification"]["predicted_category"] == "road_repair"
    assert detail_data["priority_suggestion"]["is_system_suggestion"] is True
    assert len(detail_data["related_complaints"]) >= 1

    # Priority rule unit verification
    prio = suggest_complaint_priority(
        category="drainage",
        issue_type="broken_manhole",
        text="Open manhole flooding main road outside hospital entrance",
        nearby_related_count=3,
    )
    assert prio["suggested_priority"] == "critical"
    assert "disclaimer" in prio
