"""Full 20-step cross-dashboard integration test proving Citizen, Admin, and Worker
operate seamlessly over a single persistent SQLite database.
"""

from __future__ import annotations

import io
from PIL import Image

from app.extensions import db
from app.models import (
    Assignment,
    CitizenFeedback,
    Complaint,
    ComplaintStatus,
    ComplaintStatusHistory,
    DuplicateComplaintMatch,
    LinkedComplaintReporter,
    Notification,
    PriorityLevel,
    SupportInquiry,
    User,
    UserRole,
)
from app.services.stats import get_public_overview_stats


def _sample_png() -> io.BytesIO:
    img = Image.new("RGB", (180, 180), (92, 96, 100))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _login(client, role: str, email: str, password: str = "Password#123"):
    resp = client.post(
        f"/auth/login/{role}",
        data={"email": email, "password": password},
        follow_redirects=False,
    )
    assert resp.status_code == 302


def test_complete_20_step_cross_dashboard_lifecycle(client, seeded_users):
    citizen = seeded_users["citizen"]
    admin = seeded_users["admin"]
    worker = seeded_users["worker"]
    wp = seeded_users["worker_profile"]

    # Create a second citizen who will link/follow this complaint to verify follower notifications
    follower = User(
        full_name="Follower Citizen",
        email="follower@infraguard.example",
        role=UserRole.CITIZEN,
        is_active_account=True,
    )
    follower.set_password("Password#123")
    db.session.add(follower)
    db.session.commit()

    # 1. Citizen logs in
    _login(client, "citizen", citizen.email)

    # 2 & 3. Citizen uploads photograph + image verification runs
    up = client.post(
        "/citizen/report/api/upload-photo",
        data={"photo": (_sample_png(), "road_issue.png"), "is_primary": "true"},
        content_type="multipart/form-data",
    )
    assert up.status_code == 200 and up.get_json()["ok"] is True
    assert (
        client.post(
            "/citizen/report/step-1",
            data={"manual_review_opt_in": "1"},
            follow_redirects=False,
        ).status_code
        == 302
    )

    # 4. Citizen enters description & location
    assert (
        client.post(
            "/citizen/report/step-2",
            data={
                "service_group": "Road",
                "issue_type": "Pothole",
                "description": "Deep pothole near Central Library crosswalk.",
            },
            follow_redirects=False,
        ).status_code
        == 302
    )
    assert (
        client.post(
            "/citizen/report/step-3",
            data={
                "address_text": "101 Library Way",
                "ward_or_zone": "Test Sector",
                "latitude": "31.5205",
                "longitude": "74.3585",
            },
            follow_redirects=False,
        ).status_code
        == 302
    )

    # 5 & 6. Duplicate check runs on Step 4 & Complaint is saved
    assert client.get("/citizen/report/step-4").status_code == 200
    with client.session_transaction() as sess:
        idem = sess["report_draft"]["idempotency_token"]
    s4 = client.post(
        "/citizen/report/step-4",
        data={"idempotency_token": idem},
        follow_redirects=False,
    )
    assert s4.status_code == 302

    complaint = Complaint.query.filter_by(reporter_id=citizen.id).first()
    assert complaint is not None
    assert complaint.status == ComplaintStatus.PENDING_REVIEW

    # Link follower citizen to the same complaint
    db.session.add(LinkedComplaintReporter(complaint_id=complaint.id, user_id=follower.id))
    db.session.commit()

    client.post("/auth/logout")

    # 7. Administrator receives notification & unread polling works
    _login(client, "admin", admin.email)
    unread_json = client.get("/api/notifications/unread").get_json()
    assert unread_json["unread_count"] >= 1
    assert Notification.query.filter_by(recipient_id=admin.id, complaint_id=complaint.id).count() >= 1

    # 8. Administrator reviews and approves the complaint
    client.post(
        f"/admin/complaints/{complaint.id}/approve",
        data={"priority": PriorityLevel.HIGH, "remarks": "Verified and prioritized for repair."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.APPROVED

    # 9. Administrator assigns worker
    client.post(
        f"/admin/complaints/{complaint.id}/assign",
        data={"worker_profile_id": str(wp.id), "instructions": "Patch and level asphalt."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.ASSIGNED
    assignment = Assignment.query.filter_by(complaint_id=complaint.id, is_active=True).first()
    assert assignment is not None
    client.post("/auth/logout")

    # 10. Worker receives notification and opens it via authorized notification route
    _login(client, "worker", worker.email)
    worker_notif = Notification.query.filter_by(
        recipient_id=worker.id, complaint_id=complaint.id
    ).first()
    assert worker_notif is not None
    open_resp = client.get(f"/notifications/{worker_notif.id}/open", follow_redirects=False)
    assert open_resp.status_code == 302
    assert f"/worker/tasks/{assignment.id}" in open_resp.headers["Location"]

    # 11 & 12. Worker accepts task and starts maintenance
    client.post(f"/worker/tasks/{assignment.id}/accept")
    client.post(f"/worker/tasks/{assignment.id}/start")
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.IN_PROGRESS
    client.post("/auth/logout")

    # 13. Citizen sees the updated In Progress status in real time from shared DB
    _login(client, "citizen", citizen.email)
    detail_html = client.get(f"/citizen/complaints/{complaint.id}").get_data(as_text=True)
    assert "In Progress" in detail_html
    client.post("/auth/logout")

    # 14 & 15. Worker uploads before + after repair evidence -> Awaiting Verification
    _login(client, "worker", worker.email)
    client.post(
        f"/worker/tasks/{assignment.id}/evidence/upload",
        data={"photo": (_sample_png(), "before.png"), "evidence_type": "before"},
        headers={"X-Requested-With": "XMLHttpRequest"},
        content_type="multipart/form-data",
    )
    client.post(
        f"/worker/tasks/{assignment.id}/evidence/upload",
        data={"photo": (_sample_png(), "after.png"), "evidence_type": "after"},
        headers={"X-Requested-With": "XMLHttpRequest"},
        content_type="multipart/form-data",
    )
    client.post(
        f"/worker/tasks/{assignment.id}/submit-completion",
        data={"completion_notes": "Asphalt patched and rolled smoothly."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.AWAITING_VERIFICATION
    client.post("/auth/logout")

    # 16 & 17. Administrator verifies repair -> Resolved
    _login(client, "admin", admin.email)
    client.post(
        f"/admin/verification/{complaint.id}/approve",
        data={"remarks": "Repair evidence inspected and approved."},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.RESOLVED
    assert complaint.resolved_at is not None
    client.post("/auth/logout")

    # 18, 19 & 20. Citizen & Linked Follower received final notifications, history preserved, PDF downloadable
    assert Notification.query.filter_by(recipient_id=follower.id, complaint_id=complaint.id).count() >= 4
    assert ComplaintStatusHistory.query.filter_by(complaint_id=complaint.id).count() >= 6

    _login(client, "citizen", citizen.email)
    assert client.get("/notifications").status_code == 200
    pdf_resp = client.get(f"/citizen/complaints/{complaint.id}/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.data.startswith(b"%PDF")
    pdf_resp.close()

    # Citizen submits feedback -> does NOT reopen complaint, prevents duplicate feedback
    client.post(
        f"/citizen/complaints/{complaint.id}/feedback",
        data={"rating": "5", "comment": "Fast and clean repair!"},
    )
    db.session.refresh(complaint)
    assert complaint.status == ComplaintStatus.RESOLVED
    assert CitizenFeedback.query.filter_by(complaint_id=complaint.id).count() == 1


def test_support_inbox_persistence_and_duplicate_non_inflation(client, seeded_users):
    # 1. Public contact form persists to SupportInquiry table
    resp = client.post(
        "/contact",
        data={
            "sender_name": "Civic Visitor",
            "sender_email": "visitor@infraguard.example",
            "topic": "Accessibility Feedback",
            "message": "The keyboard navigation and list view worked nicely.",
        },
        follow_redirects=False,
    )
    assert resp.status_code == 302
    saved = SupportInquiry.query.filter_by(sender_email="visitor@infraguard.example").first()
    assert saved is not None and saved.topic == "Accessibility Feedback"

    # 2. Confirmed duplicate complaint does NOT inflate resolved count
    citizen = seeded_users["citizen"]
    orig = Complaint(
        reference_code="IG-INT-ORIG",
        reporter_id=citizen.id,
        title="Original pothole",
        description="Original report",
        category="Pothole",
        status=ComplaintStatus.RESOLVED,
        latitude=31.52,
        longitude=74.35,
        address_text="Main St",
    )
    dup = Complaint(
        reference_code="IG-INT-DUP",
        reporter_id=citizen.id,
        title="Duplicate pothole",
        description="Duplicate report",
        category="Pothole",
        status=ComplaintStatus.RESOLVED,
        latitude=31.52,
        longitude=74.35,
        address_text="Main St",
    )
    db.session.add_all([orig, dup])
    db.session.flush()
    db.session.add(
        DuplicateComplaintMatch(
            source_complaint_id=dup.id,
            matched_complaint_id=orig.id,
            similarity_score=0.95,
            distance_meters=2.0,
            resolution_status="confirmed",
        )
    )
    db.session.commit()

    stats = get_public_overview_stats()
    assert stats["resolved_reports"] == 1  # Confirmed duplicate excluded!
