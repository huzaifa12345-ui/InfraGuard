"""End-to-end automated tests for the complete InfraGuard Worker Dashboard."""

from __future__ import annotations

import io
from PIL import Image

from app.extensions import db
from app.models import (
    Assignment,
    Complaint,
    ComplaintStatus,
    MaintenanceProgressUpdate,
    Notification,
    PriorityLevel,
    RepairEvidence,
)


def _login_worker(client, email: str = "worker@infraguard.example"):
    resp = client.post(
        "/auth/login/worker",
        data={"email": email, "password": "Password#123"},
        follow_redirects=False,
    )
    assert resp.status_code == 302


def _make_clean_repaired_png() -> io.BytesIO:
    """Create a smooth repaired-surface PNG (no visible damage — must pass worker upload)."""
    img = Image.new("RGB", (180, 180), (95, 98, 102))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_complete_worker_workflow_evidence_returned_task_and_history(client, seeded_users):
    citizen = seeded_users["citizen"]
    admin = seeded_users["admin"]
    worker = seeded_users["worker"]
    wp = seeded_users["worker_profile"]

    complaint = Complaint(
        reference_code="IG-WRK-FLOW1",
        reporter_id=citizen.id,
        title="Broken storm drain cover",
        description="Damaged cast-iron drain cover near bus stop.",
        category="Broken drainage cover",
        priority=PriorityLevel.HIGH,
        status=ComplaintStatus.ASSIGNED,
        latitude=31.521,
        longitude=74.356,
        address_text="88 Transit Ave",
        ward_or_zone="Test Sector",
    )
    db.session.add(complaint)
    db.session.flush()

    assignment = Assignment(
        complaint_id=complaint.id,
        worker_profile_id=wp.id,
        assigned_by_admin_id=admin.id,
        instructions="Replace grate and verify flush seating.",
        is_active=True,
    )
    db.session.add(assignment)
    db.session.commit()

    _login_worker(client)

    # 1. Cannot skip Assigned -> In Progress or Submit Completion directly
    client.post(f"/worker/tasks/{assignment.id}/start")
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.ASSIGNED

    client.post(
        f"/worker/tasks/{assignment.id}/submit-completion",
        data={"completion_notes": "Skipping steps"},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.ASSIGNED

    # 2. Accept Task (Assigned -> Accepted)
    client.post(f"/worker/tasks/{assignment.id}/accept")
    db.session.refresh(complaint)
    db.session.refresh(assignment)
    assert complaint.status == ComplaintStatus.ACCEPTED
    assert assignment.accepted_at is not None

    # 3. Start Work (Accepted -> In Progress)
    client.post(f"/worker/tasks/{assignment.id}/start")
    db.session.refresh(complaint)
    db.session.refresh(assignment)
    assert complaint.status == ComplaintStatus.IN_PROGRESS
    assert assignment.started_at is not None

    # 4. Cannot set Off Duty while task is In Progress
    client.post("/worker/availability", data={"availability_status": "Off Duty"})
    db.session.refresh(wp)
    assert wp.availability_status == "Available"

    # 5. Report Delay notifies administrator and stores estimated completion date
    client.post(
        f"/worker/tasks/{assignment.id}/progress",
        data={
            "update_summary": "Waiting for replacement iron grate from depot",
            "percent_complete": "40",
            "is_delay": "1",
            "estimated_completion_date": "2026-12-20",
        },
    )
    delay_row = MaintenanceProgressUpdate.query.filter_by(
        complaint_id=complaint.id, is_delay=True
    ).first()
    assert delay_row is not None
    assert Notification.query.filter_by(recipient_id=admin.id, complaint_id=complaint.id).count() >= 1

    # 6. Cannot submit completion without BOTH before and after evidence
    client.post(
        f"/worker/tasks/{assignment.id}/submit-completion",
        data={"completion_notes": "Done without photos"},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.IN_PROGRESS

    # Upload before-repair and after-repair evidence (smooth repaired surface passes!)
    up_before = client.post(
        f"/worker/tasks/{assignment.id}/evidence/upload",
        data={"photo": (_make_clean_repaired_png(), "before.png"), "evidence_type": "before"},
        headers={"X-Requested-With": "XMLHttpRequest"},
        content_type="multipart/form-data",
    )
    assert up_before.status_code == 200 and up_before.get_json()["ok"] is True

    up_after = client.post(
        f"/worker/tasks/{assignment.id}/evidence/upload",
        data={"photo": (_make_clean_repaired_png(), "after.png"), "evidence_type": "after"},
        headers={"X-Requested-With": "XMLHttpRequest"},
        content_type="multipart/form-data",
    )
    assert up_after.status_code == 200 and up_after.get_json()["ok"] is True

    # 7. Submit Completed Work -> Awaiting Verification (never directly Resolved!)
    client.post(
        f"/worker/tasks/{assignment.id}/submit-completion",
        data={"completion_notes": "Installed new iron grate and cleared silt."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.AWAITING_VERIFICATION

    # 8. Admin returns task for correction -> previous evidence preserved -> worker uploads new after photo & resubmits
    client.post("/auth/logout")
    client.post(
        "/auth/login/admin",
        data={"email": "admin@infraguard.example", "password": "Password#123"},
    )
    client.post(
        f"/admin/verification/{complaint.id}/return",
        data={"remarks": "Please re-seal the curb edge and upload a closer after photo."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.RETURNED_FOR_CORRECTION

    client.post("/auth/logout")
    _login_worker(client)

    detail_page = client.get(f"/worker/tasks/{assignment.id}")
    assert detail_page.status_code == 200
    assert "re-seal the curb edge" in detail_page.get_data(as_text=True)

    # Upload new after photo -> old returned evidence MUST remain preserved!
    client.post(
        f"/worker/tasks/{assignment.id}/evidence/upload",
        data={"photo": (_make_clean_repaired_png(), "after_v2.png"), "evidence_type": "after"},
        headers={"X-Requested-With": "XMLHttpRequest"},
        content_type="multipart/form-data",
    )
    assert RepairEvidence.query.filter_by(complaint_id=complaint.id).count() == 3

    client.post(
        f"/worker/tasks/{assignment.id}/submit-completion",
        data={"completion_notes": "Curb edge re-sealed and verified flush."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.AWAITING_VERIFICATION

    # 9. Admin approves & resolves -> appears in worker's filterable Work History
    client.post("/auth/logout")
    client.post(
        "/auth/login/admin",
        data={"email": "admin@infraguard.example", "password": "Password#123"},
    )
    client.post(
        f"/admin/verification/{complaint.id}/approve",
        data={"remarks": "Verified satisfactory repair."},
    )
    client.post("/auth/logout")

    _login_worker(client)
    hist_resp = client.get("/worker/history?q=IG-WRK-FLOW1")
    assert hist_resp.status_code == 200
    assert "IG-WRK-FLOW1" in hist_resp.get_data(as_text=True)

    # 10. Deactivated worker loses access immediately
    worker.is_active_account = False
    db.session.commit()
    deact_resp = client.get("/worker/dashboard", follow_redirects=False)
    assert deact_resp.status_code == 302
