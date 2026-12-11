"""End-to-end automated tests for the complete InfraGuard Citizen Experience."""

from __future__ import annotations

import io
import random

from PIL import Image, ImageDraw

from app.extensions import db
from app.models import (
    CitizenFeedback,
    Complaint,
    ComplaintStatus,
    ComplaintStatusHistory,
    LinkedComplaintReporter,
    Notification,
)


def _login_citizen(client, email: str = "citizen@infraguard.example"):
    resp = client.post(
        "/auth/login/citizen",
        data={"email": email, "password": "Password#123"},
        follow_redirects=False,
    )
    assert resp.status_code == 302


def _make_flat_irrelevant_png() -> io.BytesIO:
    """Create a solid neon-pink flat graphic (clearly irrelevant to road/drainage)."""
    img = Image.new("RGB", (200, 200), (255, 20, 220))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _make_textured_road_jpg() -> io.BytesIO:
    """Create a realistic textured asphalt-gray road image with a dark pothole cavity."""
    rng = random.Random(42)
    img = Image.new("RGB", (240, 240))
    pixels = img.load()
    for y in range(240):
        for x in range(240):
            base = rng.randint(75, 135)
            # Simulate asphalt grain + high-contrast gravel edges
            if (x + y) % 3 == 0:
                base = max(35, base - 35)
            pixels[x, y] = (base, base + 2, base + 4)
    draw = ImageDraw.Draw(img)
    draw.ellipse((70, 80, 175, 165), fill=(32, 34, 38), outline=(185, 185, 185), width=4)
    draw.line((10, 120, 230, 130), fill=(210, 210, 205), width=3)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    buf.seek(0)
    return buf


def test_step1_blocks_spoofed_and_handles_missing_model_honestly(client, seeded_users):
    _login_citizen(client)

    # 1. Spoofed non-image file must be rejected
    bad_resp = client.post(
        "/citizen/report/api/upload-photo",
        data={"photo": (io.BytesIO(b"not an image"), "fake.jpg"), "is_primary": "true"},
        content_type="multipart/form-data",
    )
    assert bad_resp.status_code == 400
    assert bad_resp.get_json()["ok"] is False

    # 2. When no trained PyTorch checkpoint is installed, valid image enters honest manual review
    #    (never marked as AI-verified, and progression requires explicit manual_review_opt_in=1)
    up_resp = client.post(
        "/citizen/report/api/upload-photo",
        data={"photo": (_make_flat_irrelevant_png(), "sample.png"), "is_primary": "true"},
        content_type="multipart/form-data",
    )
    assert up_resp.status_code == 200
    payload = up_resp.get_json()
    assert payload["model_available"] is False
    assert payload["is_ai_verified"] is False
    assert payload["decision"] == "uncertain"
    assert payload["allow_manual_review"] is True
    assert payload["training_command"] is not None

    # Without explicit manual_review_opt_in, Step 1 blocks progression
    step1_post = client.post("/citizen/report/step-1", follow_redirects=False)
    assert step1_post.status_code == 400
    assert client.get("/citizen/report/step-2", follow_redirects=False).status_code == 302


def test_full_four_step_wizard_idempotency_pdf_and_feedback(client, seeded_users):
    citizen = seeded_users["citizen"]
    admin = seeded_users["admin"]
    _login_citizen(client)

    # Step 1: Upload valid road photo (enters manual review when checkpoint is absent)
    up_resp = client.post(
        "/citizen/report/api/upload-photo",
        data={"photo": (_make_textured_road_jpg(), "pothole_road.jpg"), "is_primary": "true"},
        content_type="multipart/form-data",
    )
    assert up_resp.status_code == 200
    up_data = up_resp.get_json()
    assert up_data["ok"] is True

    # Proceed Step 1 -> Step 2 (confirming manual review when model unavailable)
    assert (
        client.post(
            "/citizen/report/step-1",
            data={"manual_review_opt_in": "1"},
            follow_redirects=False,
        ).status_code
        == 302
    )

    # Step 2: Describe issue
    s2 = client.post(
        "/citizen/report/step-2",
        data={
            "service_group": "Road",
            "issue_type": "Pothole",
            "description": "Large deep pothole near the eastbound pedestrian crosswalk.",
        },
        follow_redirects=False,
    )
    assert s2.status_code == 302
    assert "/citizen/report/step-3" in s2.headers["Location"]

    # Step 3: Select location
    s3 = client.post(
        "/citizen/report/step-3",
        data={
            "address_text": "210 Maple Avenue Crosswalk",
            "ward_or_zone": "North Sector",
            "latitude": "31.5221",
            "longitude": "74.3602",
        },
        follow_redirects=False,
    )
    assert s3.status_code == 302
    assert "/citizen/report/step-4" in s3.headers["Location"]

    # Step 4: Review page contains idempotency token
    review_page = client.get("/citizen/report/step-4")
    assert review_page.status_code == 200
    with client.session_transaction() as sess:
        idem_token = sess["report_draft"]["idempotency_token"]

    # Submit Step 4
    s4 = client.post(
        "/citizen/report/step-4",
        data={"idempotency_token": idem_token},
        follow_redirects=False,
    )
    assert s4.status_code == 302
    assert "/citizen/report/confirmation/IG-" in s4.headers["Location"]

    # Verify persistent DB records: Complaint, StatusHistory, Citizen + Admin Notifications
    complaints = Complaint.query.filter_by(reporter_id=citizen.id).all()
    assert len(complaints) == 1
    created = complaints[0]
    assert created.status == ComplaintStatus.PENDING_REVIEW
    assert ComplaintStatusHistory.query.filter_by(complaint_id=created.id).count() == 1
    assert Notification.query.filter_by(recipient_id=admin.id, complaint_id=created.id).count() == 1
    assert Notification.query.filter_by(recipient_id=citizen.id, complaint_id=created.id).count() == 1

    # Confirm idempotency: re-posting same token does NOT create a second complaint
    dup_post = client.post(
        "/citizen/report/step-4",
        data={"idempotency_token": idem_token},
        follow_redirects=False,
    )
    assert dup_post.status_code == 302
    assert Complaint.query.filter_by(reporter_id=citizen.id).count() == 1

    # Confirmation page loads
    conf_resp = client.get(f"/citizen/report/confirmation/{created.reference_code}")
    assert conf_resp.status_code == 200
    assert created.reference_code in conf_resp.get_data(as_text=True)

    # My Complaints search & filter
    list_resp = client.get(f"/citizen/complaints?q={created.reference_code}&status=Pending+Review")
    assert list_resp.status_code == 200
    assert created.reference_code in list_resp.get_data(as_text=True)

    # PDF Summary Download returns valid ReportLab PDF bytes
    pdf_resp = client.get(f"/citizen/complaints/{created.id}/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.mimetype == "application/pdf"
    assert pdf_resp.data.startswith(b"%PDF")
    pdf_resp.close()

    # Feedback rejected before Resolved, accepted after Resolved
    fb_early = client.post(
        f"/citizen/complaints/{created.id}/feedback",
        data={"rating": "5", "comment": "Too early"},
        follow_redirects=False,
    )
    assert fb_early.status_code == 302
    assert CitizenFeedback.query.filter_by(complaint_id=created.id).first() is None

    created.status = ComplaintStatus.RESOLVED
    db.session.commit()

    fb_ok = client.post(
        f"/citizen/complaints/{created.id}/feedback",
        data={"rating": "5", "comment": "Smooth repair, thank you!"},
        follow_redirects=False,
    )
    assert fb_ok.status_code == 302
    fb = CitizenFeedback.query.filter_by(complaint_id=created.id).first()
    assert fb is not None and fb.rating == 5


def test_duplicate_detection_and_linking(client, seeded_users):
    citizen = seeded_users["citizen"]
    existing = Complaint(
        reference_code="IG-2026-8888",
        reporter_id=seeded_users["admin"].id,
        title="Pothole near Maple Avenue",
        description="Deep pothole near Maple Avenue crosswalk.",
        category="Pothole",
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.5221,
        longitude=74.3602,
        address_text="210 Maple Avenue",
    )
    db.session.add(existing)
    db.session.commit()

    _login_citizen(client)
    link_resp = client.post(
        f"/citizen/report/link-duplicate/{existing.id}",
        follow_redirects=False,
    )
    assert link_resp.status_code == 302
    linked = LinkedComplaintReporter.query.filter_by(
        complaint_id=existing.id, user_id=citizen.id
    ).first()
    assert linked is not None
