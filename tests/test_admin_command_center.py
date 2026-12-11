"""End-to-end automated tests for the InfraGuard Administrator Command Center."""

from __future__ import annotations

from app.extensions import db
from app.models import (
    AdministrativeAuditLog,
    ApplicationSetting,
    Assignment,
    Complaint,
    ComplaintStatus,
    DuplicateComplaintMatch,
    Notification,
    PasswordResetToken,
    PriorityLevel,
    RepairEvidence,
    User,
    WorkerProfile,
)
from app.services.admin_reports import sanitize_csv_cell


def _login_admin(client):
    resp = client.post(
        "/auth/login/admin",
        data={"email": "admin@infraguard.example", "password": "Password#123"},
        follow_redirects=False,
    )
    assert resp.status_code == 302


def test_all_ten_admin_sections_accessible_to_admin_only(client, seeded_users):
    admin_paths = (
        "/admin/dashboard",
        "/admin/complaints",
        "/admin/workers",
        "/admin/assignments",
        "/admin/verification",
        "/admin/map",
        "/admin/analytics",
        "/admin/reports",
        "/admin/audit-logs",
        "/admin/settings",
    )

    # Citizen blocked from all 10 admin sections
    client.post(
        "/auth/login/citizen",
        data={"email": "citizen@infraguard.example", "password": "Password#123"},
    )
    for path in admin_paths:
        assert client.get(path).status_code == 403
    client.post("/auth/logout")

    # Admin accesses all 10 sections cleanly
    _login_admin(client)
    for path in admin_paths:
        resp = client.get(path)
        assert resp.status_code == 200, f"Expected 200 for {path}, got {resp.status_code}"


def test_admin_complaint_triage_duplicates_assignment_and_verification(client, seeded_users):
    citizen = seeded_users["citizen"]
    worker = seeded_users["worker"]
    wp1 = seeded_users["worker_profile"]

    c1 = Complaint(
        reference_code="IG-ADM-001",
        reporter_id=citizen.id,
        title="=CMD('evil') Pothole on Central Ave",
        description="Deep pothole requiring priority review.",
        category="Pothole",
        priority=PriorityLevel.MEDIUM,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.52,
        longitude=74.35,
        address_text="100 Central Ave",
        ward_or_zone="Test Sector",
    )
    c2 = Complaint(
        reference_code="IG-ADM-002",
        reporter_id=citizen.id,
        title="Rejectable complaint",
        description="Will test mandatory rejection reason.",
        category="Pothole",
        priority=PriorityLevel.LOW,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.5201,
        longitude=74.3501,
        address_text="102 Central Ave",
    )
    db.session.add_all([c1, c2])
    db.session.flush()

    dup_match = DuplicateComplaintMatch(
        source_complaint_id=c1.id,
        matched_complaint_id=c2.id,
        similarity_score=0.82,
        distance_meters=15.0,
        resolution_status="flagged",
    )
    db.session.add(dup_match)
    db.session.commit()

    _login_admin(client)

    # 1. Confirm duplicate match
    assert (
        client.post(
            f"/admin/duplicates/{dup_match.id}/resolve",
            data={"decision": "confirmed"},
            follow_redirects=False,
        ).status_code
        == 302
    )
    db.session.refresh(dup_match)
    assert dup_match.resolution_status == "confirmed"

    # 2. Reject requires mandatory reason (>= 8 chars)
    client.post(f"/admin/complaints/{c2.id}/reject", data={"reason": "no"})
    db.session.refresh(c2)
    assert c2.status == ComplaintStatus.PENDING_REVIEW

    client.post(
        f"/admin/complaints/{c2.id}/reject",
        data={"reason": "Duplicate of IG-ADM-001 confirmed by administrator."},
    )
    db.session.refresh(c2)
    assert c2.status == ComplaintStatus.REJECTED

    # 3. Approve c1 with Critical priority and correct category
    client.post(
        f"/admin/complaints/{c1.id}/approve",
        data={"priority": PriorityLevel.CRITICAL, "category": "Damaged road surface", "remarks": "Verified severe hazard."},
    )
    db.session.refresh(c1)
    assert c1.status == ComplaintStatus.APPROVED
    assert c1.priority == PriorityLevel.CRITICAL
    assert c1.category == "Damaged road surface"

    # 4. Provision a second worker and test availability guard
    client.post(
        "/admin/workers/create",
        data={
            "full_name": "Crew Two",
            "email": "crew2@infraguard.example",
            "employee_code": "IG-WRK-902",
            "specialization": "Road Repair",
            "service_zone": "Test Sector",
            "password": "CrewPassword99",
            "max_active_tasks": "4",
        },
    )
    wp2 = WorkerProfile.query.filter_by(employee_code="IG-WRK-902").first()
    assert wp2 is not None

    # Set wp2 to Off Duty -> assigning without override must be blocked
    client.post(
        f"/admin/workers/{wp2.id}/update",
        data={"specialization": "Road Repair", "service_zone": "Test Sector", "availability_status": "Off Duty", "max_active_tasks": "4"},
    )
    client.post(f"/admin/complaints/{c1.id}/assign", data={"worker_profile_id": str(wp2.id)})
    db.session.refresh(c1)
    assert c1.status == ComplaintStatus.APPROVED  # Blocked because Off Duty!

    # Assign to Available wp1 -> succeeds & notifies worker and citizen
    client.post(
        f"/admin/complaints/{c1.id}/assign",
        data={"worker_profile_id": str(wp1.id), "instructions": "Patch and compact asphalt."},
    )
    db.session.refresh(c1)
    assert c1.status == ComplaintStatus.ASSIGNED
    assert Assignment.query.filter_by(complaint_id=c1.id, is_active=True).count() == 1
    assert Notification.query.filter_by(recipient_id=worker.id, complaint_id=c1.id).count() >= 1

    # Reassign to Available wp2 -> deactivates old assignment (no conflicting simultaneous assignments)
    client.post(
        f"/admin/workers/{wp2.id}/update",
        data={"specialization": "Road Repair", "service_zone": "Test Sector", "availability_status": "Available", "max_active_tasks": "4"},
    )
    client.post(f"/admin/complaints/{c1.id}/assign", data={"worker_profile_id": str(wp2.id)})
    assert Assignment.query.filter_by(complaint_id=c1.id, is_active=True).count() == 1
    assert Assignment.query.filter_by(complaint_id=c1.id).count() == 2

    # 5. Repair Verification: Return requires mandatory remarks, Approve resolves complaint
    c1.status = ComplaintStatus.AWAITING_VERIFICATION
    ev = RepairEvidence(
        complaint_id=c1.id,
        uploaded_by_worker_id=wp2.user_id,
        stored_filename="dummy_ev.png",
        original_filename="after.png",
        mime_type="image/png",
        file_size_bytes=123,
    )
    db.session.add(ev)
    db.session.commit()

    # Short remarks blocked
    client.post(f"/admin/verification/{c1.id}/return", data={"remarks": "bad"})
    db.session.refresh(c1)
    assert c1.status == ComplaintStatus.AWAITING_VERIFICATION

    # Approve & Resolve
    client.post(
        f"/admin/verification/{c1.id}/approve",
        data={"remarks": "Asphalt leveling verified satisfactorily."},
    )
    db.session.refresh(c1)
    db.session.refresh(ev)
    db.session.refresh(wp2)
    assert c1.status == ComplaintStatus.RESOLVED
    assert c1.resolved_at is not None
    assert ev.verification_status == "approved"
    assert wp2.completed_tasks_count == 1
    assert Assignment.query.filter_by(complaint_id=c1.id, is_active=True).count() == 0

    # 6. Secure worker credential reset issues token without logging raw token
    client.post(f"/admin/workers/{wp2.user_id}/reset-credentials")
    assert PasswordResetToken.query.filter_by(user_id=wp2.user_id, used_at=None).count() == 1

    # 7. CSV Formula Injection Protection & PDF Export
    assert sanitize_csv_cell("=SUM(A1:A2)") == "'=SUM(A1:A2)"
    csv_resp = client.get("/admin/reports/export?type=complaints&format=csv")
    assert csv_resp.status_code == 200
    csv_text = csv_resp.data.decode("utf-8-sig")
    assert "'=CMD('evil')" in csv_text

    pdf_resp = client.get("/admin/reports/export?type=complaints&format=pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.data.startswith(b"%PDF")
    pdf_resp.close()

    # 8. Settings persistence & audit trail
    db.session.add(
        ApplicationSetting(
            setting_key="duplicate_radius_meters",
            setting_value="100",
            value_type="int",
            description="Radius",
        )
    )
    db.session.commit()
    client.post("/admin/settings", data={"setting_duplicate_radius_meters": "125"})
    updated_set = ApplicationSetting.query.filter_by(setting_key="duplicate_radius_meters").first()
    assert updated_set.setting_value == "125"
    assert AdministrativeAuditLog.query.filter_by(action="admin.settings_updated").count() == 1
