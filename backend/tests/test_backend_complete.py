"""Comprehensive backend tests covering auth, RBAC, lifecycle, assignments, uploads, notifications, PDFs, and CSV."""

from __future__ import annotations

from io import BytesIO

import pytest
from PIL import Image

from app import create_app
from app.models.base import UserRole
from app.models.user import User
from extensions import db


def _make_png_bytes(color: tuple[int, int, int] = (23, 107, 101)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def app_and_client(tmp_path):
    app = create_app("testing")
    app.config["LOCAL_UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    with app.app_context():
        db.create_all()
        # Seed initial admin (simulating one-time CLI creation)
        admin = User(
            full_name="System Admin",
            email="admin@example.com",
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        admin.set_password("AdminPass123!")
        db.session.add(admin)
        db.session.commit()
        yield app, app.test_client()
        db.session.remove()
        db.drop_all()


def _login(client, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    token = res.get_json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_auth_logout_profile_password_reset_and_cli_admin(app_and_client):
    app, client = app_and_client

    # CLI create-admin command works
    runner = app.test_cli_runner()
    cli_res = runner.invoke(
        args=[
            "create-admin",
            "--name",
            "Second Admin",
            "--email",
            "admin2@example.com",
            "--password",
            "SecurePass123!",
        ]
    )
    assert cli_res.exit_code == 0
    assert "Administrator account created successfully" in cli_res.output

    # Register citizen
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Nadia Citizen",
            "email": "nadia@example.com",
            "password": "OldPassword123!",
            "phone": "+923001112222",
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.get_json()['data']['access_token']}"}

    # Update profile
    upd = client.patch("/api/v1/auth/me", headers=headers, json={"full_name": "Nadia Updated"})
    assert upd.status_code == 200
    assert upd.get_json()["data"]["user"]["full_name"] == "Nadia Updated"

    # Logout revokes existing token immediately
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401

    # Password reset flow (dev/test token delivery)
    reset_req = client.post(
        "/api/v1/auth/password-reset/request",
        json={"email": "nadia@example.com"},
    )
    assert reset_req.status_code == 200
    reset_token = reset_req.get_json()["data"]["dev_reset_token"]
    confirm = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": reset_token, "new_password": "NewPassword123!"},
    )
    assert confirm.status_code == 200

    # Old password fails, new password succeeds
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "nadia@example.com", "password": "OldPassword123!"},
        ).status_code
        == 401
    )
    new_headers = _login(client, "nadia@example.com", "NewPassword123!")
    assert client.get("/api/v1/auth/me", headers=new_headers).status_code == 200


def test_full_lifecycle_rbac_uploads_notifications_and_exports(app_and_client):
    _, client = app_and_client
    admin_headers = _login(client, "admin@example.com", "AdminPass123!")

    # Citizens 1 and 2 register
    c1_token = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Citizen One", "email": "c1@example.com", "password": "Password123!"},
    ).get_json()["data"]["access_token"]
    c1_headers = {"Authorization": f"Bearer {c1_token}"}

    c2_token = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Citizen Two", "email": "c2@example.com", "password": "Password123!"},
    ).get_json()["data"]["access_token"]
    c2_headers = {"Authorization": f"Bearer {c2_token}"}

    # Citizen cannot create workers
    assert (
        client.post(
            "/api/v1/workers",
            headers=c1_headers,
            json={
                "full_name": "Unauthorized Worker",
                "email": "badworker@example.com",
                "password": "Password123!",
            },
        ).status_code
        == 403
    )

    # Admin creates two workers (road_repair and drainage)
    w1_res = client.post(
        "/api/v1/workers",
        headers=admin_headers,
        json={
            "full_name": "Tariq Road Crew",
            "email": "w1@example.com",
            "password": "WorkerPass123!",
            "specialization": "road_repair",
            "service_zone": "Zone A",
        },
    )
    assert w1_res.status_code == 201
    w1_id = w1_res.get_json()["data"]["id"]
    w1_headers = _login(client, "w1@example.com", "WorkerPass123!")

    w2_res = client.post(
        "/api/v1/workers",
        headers=admin_headers,
        json={
            "full_name": "Usman General Crew",
            "email": "w2@example.com",
            "password": "WorkerPass123!",
            "specialization": "general",
            "service_zone": "Zone A",
        },
    )
    assert w2_res.status_code == 201
    w2_id = w2_res.get_json()["data"]["id"]
    w2_headers = _login(client, "w2@example.com", "WorkerPass123!")

    # Citizen 1 submits a road repair complaint with a real PNG image
    submit_res = client.post(
        "/api/v1/complaints",
        headers=c1_headers,
        data={
            "title": "Severe pothole near school gate",
            "description": "Deep asphalt pothole endangering students and commuters.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": "31.5204",
            "longitude": "74.3587",
            "address": "School Road, Block B",
            "ward_or_zone": "Zone A",
            "images": (BytesIO(_make_png_bytes()), "pothole.png"),
        },
        content_type="multipart/form-data",
    )
    assert submit_res.status_code == 201
    complaint_data = submit_res.get_json()["data"]
    code = complaint_data["complaint_code"]
    img_id = complaint_data["images"][0]["id"]
    assert complaint_data["status"] == "pending"

    # Duplicate rapid submission blocked (409 Conflict)
    dup_check = client.post(
        "/api/v1/complaints/check-duplicate",
        headers=c2_headers,
        json={
            "title": "Severe pothole near school gate",
            "description": "Deep asphalt pothole endangering students and commuters.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.52042,
            "longitude": 74.35872,
        },
    )
    assert dup_check.status_code == 200
    assert dup_check.get_json()["data"]["is_duplicate"] is True
    assert dup_check.get_json()["data"]["matched_complaint_code"] == code

    dup_res = client.post(
        "/api/v1/complaints",
        headers=c1_headers,
        json={
            "title": "Severe pothole near school gate",
            "description": "Deep asphalt pothole endangering students and commuters.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
        },
    )
    assert dup_res.status_code == 409

    # Invalid/fake image upload rejected (422)
    bad_img = client.post(
        f"/api/v1/complaints/{code}/images",
        headers=c1_headers,
        data={"image": (BytesIO(b"not-a-real-image"), "fake.jpg")},
        content_type="multipart/form-data",
    )
    assert bad_img.status_code == 422

    # RBAC: Citizen 2 CANNOT view Citizen 1's private complaint or private image
    assert client.get(f"/api/v1/complaints/{code}", headers=c2_headers).status_code == 403
    assert (
        client.get(f"/api/v1/complaints/{code}/images/{img_id}/file", headers=c2_headers).status_code
        == 403
    )
    # Citizen 1 CAN download their own private image
    own_img = client.get(f"/api/v1/complaints/{code}/images/{img_id}/file", headers=c1_headers)
    assert own_img.status_code == 200
    assert own_img.mimetype == "image/png"

    # Admin approves complaint (pending -> approved)
    approve_res = client.post(
        f"/api/v1/complaints/{code}/review",
        headers=admin_headers,
        json={"decision": "approve", "remarks": "Verified high-priority hazard."},
    )
    assert approve_res.status_code == 200
    assert approve_res.get_json()["data"]["status"] == "approved"

    # Admin assigns complaint to Worker 1 (approved -> assigned)
    assign_res = client.post(
        "/api/v1/assignments",
        headers=admin_headers,
        json={
            "complaint_code": code,
            "worker_id": w1_id,
            "instructions": "Patch asphalt and compact sub-base.",
        },
    )
    assert assign_res.status_code == 201
    a1_id = assign_res.get_json()["data"]["id"]

    # Admin reassigns to Worker 2
    reassign_res = client.post(
        f"/api/v1/assignments/{a1_id}/reassign",
        headers=admin_headers,
        json={"new_worker_id": w2_id, "reason": "Zone A crew balancing"},
    )
    assert reassign_res.status_code == 200
    a2_id = reassign_res.get_json()["data"]["id"]

    # Assignment history shows both records
    hist = client.get(f"/api/v1/assignments/history/{code}", headers=admin_headers)
    assert hist.status_code == 200
    assert len(hist.get_json()["data"]) == 2

    # Worker 1 cannot start Worker 2's assignment
    assert client.post(f"/api/v1/assignments/{a2_id}/start", headers=w1_headers).status_code == 403

    # Worker 2 starts work (assigned -> in_progress)
    start_res = client.post(f"/api/v1/assignments/{a2_id}/start", headers=w2_headers)
    assert start_res.status_code == 200

    # Worker 2 submits repair evidence (in_progress -> work_submitted)
    work_res = client.post(
        f"/api/v1/assignments/{a2_id}/submit-work",
        headers=w2_headers,
        data={
            "completion_description": "Compacted gravel base and laid hot-mix asphalt.",
            "evidence": (BytesIO(_make_png_bytes((20, 44, 59))), "after_repair.png"),
        },
        content_type="multipart/form-data",
    )
    assert work_res.status_code == 200
    ev_id = work_res.get_json()["data"]["evidence"][0]["id"]

    # Worker 2 CANNOT resolve complaint themselves (403)
    assert (
        client.post(
            f"/api/v1/complaints/{code}/verify",
            headers=w2_headers,
            json={"decision": "approve"},
        ).status_code
        == 403
    )

    # Admin returns work for correction (work_submitted -> returned_for_correction)
    ret_res = client.post(
        f"/api/v1/complaints/{code}/verify",
        headers=admin_headers,
        json={"decision": "return", "remarks": "Please smooth road edge and re-photograph."},
    )
    assert ret_res.status_code == 200
    assert ret_res.get_json()["data"]["status"] == "returned_for_correction"

    # Worker 2 re-submits corrected evidence (returned_for_correction -> work_submitted)
    resubmit_res = client.post(
        f"/api/v1/assignments/{a2_id}/submit-work",
        headers=w2_headers,
        data={
            "completion_description": "Edges sealed and compacted; fresh photo attached.",
            "evidence": (BytesIO(_make_png_bytes((231, 168, 62))), "after_fix_2.png"),
        },
        content_type="multipart/form-data",
    )
    assert resubmit_res.status_code == 200

    # Admin approves verification -> RESOLVED
    resolve_res = client.post(
        f"/api/v1/complaints/{code}/verify",
        headers=admin_headers,
        json={"decision": "approve", "remarks": "Quality verified."},
    )
    assert resolve_res.status_code == 200
    assert resolve_res.get_json()["data"]["status"] == "resolved"

    # Evidence private download authorized for Admin & Citizen 1, forbidden for Citizen 2
    assert (
        client.get(
            f"/api/v1/assignments/{a2_id}/evidence/{ev_id}/file", headers=admin_headers
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/v1/assignments/{a2_id}/evidence/{ev_id}/file", headers=c2_headers
        ).status_code
        == 403
    )

    # Notifications check for Citizen 1 (submitted, approved, assigned, in_progress, work_submitted, resolved)
    notifs = client.get("/api/v1/notifications", headers=c1_headers)
    assert notifs.status_code == 200
    notif_items = notifs.get_json()["data"]
    assert len(notif_items) >= 5
    first_notif_id = notif_items[0]["id"]
    assert (
        client.patch(f"/api/v1/notifications/{first_notif_id}/read", headers=c1_headers).status_code
        == 200
    )
    assert client.post("/api/v1/notifications/read-all", headers=c1_headers).status_code == 200

    # Worker deactivation revokes active session immediately
    deact = client.patch(
        f"/api/v1/workers/{w1_id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert client.get("/api/v1/auth/me", headers=w1_headers).status_code == 401

    # Reports & CSV exports (PDFs start with %PDF, CSV has header + complaint code, RBAC enforced)
    assert client.get("/api/v1/reports/complaints.csv", headers=c1_headers).status_code == 403
    csv_res = client.get("/api/v1/reports/complaints.csv", headers=admin_headers)
    assert csv_res.status_code == 200
    assert "complaint_code,title,category" in csv_res.text
    assert code in csv_res.text

    for pdf_url, hdrs in [
        (f"/api/v1/reports/complaints/{code}.pdf", c1_headers),
        ("/api/v1/reports/complaints.pdf", admin_headers),
        (f"/api/v1/reports/workers/{w2_id}.pdf", w2_headers),
        ("/api/v1/reports/monthly.pdf?year=2026&month=12", admin_headers),
        ("/api/v1/reports/categories.pdf", admin_headers),
    ]:
        pdf_res = client.get(pdf_url, headers=hdrs)
        assert pdf_res.status_code == 200, f"Failed PDF endpoint {pdf_url}"
        assert pdf_res.mimetype == "application/pdf"
        assert pdf_res.data.startswith(b"%PDF")
