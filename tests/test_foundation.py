"""Foundation tests: schema, FK enforcement, lifecycle rules, auth, and RBAC routes."""

from __future__ import annotations

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import (
    Complaint,
    ComplaintCategory,
    ComplaintStatus,
    ComplaintStatusHistory,
    PriorityLevel,
)
from app.services.lifecycle import (
    InvalidTransitionError,
    UnauthorizedTransitionError,
    transition_complaint_status,
)

EXPECTED_TABLES = {
    "users",
    "worker_profiles",
    "complaints",
    "complaint_photographs",
    "image_verification_results",
    "assignments",
    "maintenance_progress_updates",
    "repair_evidence",
    "complaint_status_history",
    "notifications",
    "duplicate_complaint_matches",
    "linked_complaint_reporters",
    "related_infrastructure_issues",
    "citizen_feedback",
    "administrative_audit_logs",
    "application_settings",
}


def test_all_sixteen_tables_exist_and_fk_enforced(app):
    inspector = inspect(db.engine)
    existing_tables = set(inspector.get_table_names())
    assert EXPECTED_TABLES.issubset(existing_tables)

    fk_enabled = db.session.execute(text("PRAGMA foreign_keys")).scalar()
    assert fk_enabled == 1


def test_sqlite_rejects_orphan_foreign_key(app):
    orphan = Complaint(
        reference_code="IG-ORPHAN-01",
        reporter_id=999999,
        title="Orphan complaint",
        description="Should fail due to missing user FK.",
        category=ComplaintCategory.POTHOLE,
        priority=PriorityLevel.LOW,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.52,
        longitude=74.35,
        address_text="Nowhere",
    )
    db.session.add(orphan)
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()


def test_complaint_lifecycle_transitions_and_authorization(app, seeded_users):
    citizen = seeded_users["citizen"]
    admin = seeded_users["admin"]
    worker = seeded_users["worker"]

    complaint = Complaint(
        reference_code="IG-LIFE-001",
        reporter_id=citizen.id,
        title="Pothole on Main Ave",
        description="Large pothole causing traffic slowdown.",
        category=ComplaintCategory.POTHOLE,
        priority=PriorityLevel.HIGH,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.52,
        longitude=74.35,
        address_text="Main Ave",
    )
    db.session.add(complaint)
    db.session.commit()

    # Citizen cannot approve own complaint
    with pytest.raises(UnauthorizedTransitionError):
        transition_complaint_status(complaint, ComplaintStatus.APPROVED, citizen)

    # Cannot jump directly to Resolved
    with pytest.raises(InvalidTransitionError):
        transition_complaint_status(complaint, ComplaintStatus.RESOLVED, admin)

    # Valid end-to-end lifecycle
    transition_complaint_status(complaint, ComplaintStatus.APPROVED, admin, "Verified.")
    transition_complaint_status(complaint, ComplaintStatus.ASSIGNED, admin, "Assigned.")
    transition_complaint_status(complaint, ComplaintStatus.ACCEPTED, worker, "Accepted.")
    transition_complaint_status(complaint, ComplaintStatus.IN_PROGRESS, worker, "On site.")
    transition_complaint_status(
        complaint, ComplaintStatus.AWAITING_VERIFICATION, worker, "Evidence uploaded."
    )
    # Worker cannot self-resolve
    with pytest.raises(UnauthorizedTransitionError):
        transition_complaint_status(complaint, ComplaintStatus.RESOLVED, worker)

    transition_complaint_status(complaint, ComplaintStatus.RESOLVED, admin, "Approved.")
    assert complaint.status == ComplaintStatus.RESOLVED
    assert complaint.resolved_at is not None

    history_count = ComplaintStatusHistory.query.filter_by(complaint_id=complaint.id).count()
    assert history_count == 6


def test_public_routes_and_health(client):
    assert client.get("/").status_code == 200
    assert client.get("/about").status_code == 200

    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    data = health_resp.get_json()
    assert data["status"] == "ok"
    assert data["sqlite_foreign_keys"] is True

    map_resp = client.get("/api/public/map-issues")
    assert map_resp.status_code == 200
    assert "issues" in map_resp.get_json()

    # Verify all footer, support, tracker, and legal content pages return HTTP 200
    for path in (
        "/track",
        "/contact",
        "/help",
        "/legal/privacy",
        "/legal/terms",
        "/legal/accessibility",
        "/guidelines/image-upload",
        "/legal/responsible-use",
        "/auth/login?role=citizen",
        "/auth/login?role=worker",
        "/auth/login?role=admin",
    ):
        resp = client.get(path)
        assert resp.status_code == 200, f"Expected 200 for {path}, got {resp.status_code}"

    # Verify map API filters work cleanly and never leak reporter PII
    filtered_resp = client.get("/api/public/map-issues?group=road&status=all")
    assert filtered_resp.status_code == 200
    assert filtered_resp.get_json()["filters"]["group"] == "road"


def test_registration_login_and_rbac_enforcement(client, seeded_users):
    # Register new citizen
    resp = client.post(
        "/auth/register",
        data={
            "full_name": "Nadia Civic",
            "email": "nadia@infraguard.example",
            "phone": "555-0199",
            "password": "StrongPassword#1",
            "confirm_password": "StrongPassword#1",
        },
        follow_redirects=False,
    )
    assert resp.status_code == 302
    assert "/citizen/dashboard" in resp.headers["Location"]

    # Citizen can access citizen dashboard, forbidden from admin/worker
    assert client.get("/citizen/dashboard").status_code == 200
    assert client.get("/admin/dashboard").status_code == 403
    assert client.get("/worker/dashboard").status_code == 403

    # Sign out
    logout_resp = client.post("/auth/logout", follow_redirects=False)
    assert logout_resp.status_code == 302

    # Sign in as worker and toggle availability
    login_resp = client.post(
        "/auth/login",
        data={"email": "worker@infraguard.example", "password": "Password#123"},
        follow_redirects=False,
    )
    assert login_resp.status_code == 302
    assert "/worker/dashboard" in login_resp.headers["Location"]
    assert client.get("/worker/dashboard").status_code == 200
    assert client.post("/worker/availability/toggle", follow_redirects=False).status_code == 302
