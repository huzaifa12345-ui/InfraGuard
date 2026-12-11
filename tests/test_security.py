"""Automated security & authorization test suite for InfraGuard.

Verifies:
- Role-based access control across Citizen, Worker, and Administrator boundaries
- Unauthenticated redirection to role-appropriate login portals
- Object-level data isolation (private complaints, linked complaints, unassigned worker tasks)
- Citizen PII redaction from worker task views
- Public registration privilege-escalation resistance
- CSRF rejection on missing/invalid tokens
- Secure scrypt password storage
- Protected private file downloads (complaint photos & repair evidence)
- Single-use expiring password reset tokens & session expiration
- Security response headers & CSP
"""

from __future__ import annotations

import hashlib
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app import create_app
from app.extensions import db
from app.models import (
    Assignment,
    Complaint,
    ComplaintCategory,
    ComplaintPhotograph,
    ComplaintStatus,
    LinkedComplaintReporter,
    PasswordResetToken,
    PriorityLevel,
    RepairEvidence,
    User,
    UserRole,
    WorkerProfile,
)


def _login(client, portal_path: str, email: str, password: str = "Password#123"):
    return client.post(
        portal_path,
        data={"email": email, "password": password},
        follow_redirects=False,
    )


def _create_second_citizen() -> User:
    u = User(
        full_name="Other Citizen",
        email="other.citizen@infraguard.example",
        phone="+1-555-9999",
        role=UserRole.CITIZEN,
        is_active_account=True,
    )
    u.set_password("Password#123")
    db.session.add(u)
    db.session.commit()
    return u


def _create_second_worker() -> tuple[User, WorkerProfile]:
    u = User(
        full_name="Second Worker",
        email="worker2@infraguard.example",
        role=UserRole.WORKER,
        is_active_account=True,
    )
    u.set_password("Password#123")
    db.session.add(u)
    db.session.flush()
    wp = WorkerProfile(
        user_id=u.id,
        employee_code="WRK-TEST-02",
        specialization="Drainage",
        service_zone="South Sector",
        is_available=True,
    )
    db.session.add(wp)
    db.session.commit()
    return u, wp


def test_citizens_cannot_access_admin_or_worker_endpoints(client, seeded_users):
    resp = _login(client, "/auth/login/citizen", "citizen@infraguard.example")
    assert resp.status_code == 302

    assert client.get("/admin/dashboard").status_code == 403
    assert client.post("/admin/workers/create", data={"full_name": "Sneaky"}).status_code == 403
    assert client.get("/worker/dashboard").status_code == 403
    assert client.post("/worker/availability/toggle").status_code == 403


def test_workers_cannot_access_admin_or_citizen_endpoints(client, seeded_users):
    resp = _login(client, "/auth/login/worker", "worker@infraguard.example")
    assert resp.status_code == 302

    assert client.get("/admin/dashboard").status_code == 403
    assert client.post("/admin/workers/create", data={"full_name": "Sneaky"}).status_code == 403
    assert client.get("/citizen/dashboard").status_code == 403


def test_role_portal_rejects_mismatched_role_login(client, seeded_users):
    # Citizen trying to sign in on Admin or Worker portal must be rejected with 403
    assert _login(client, "/auth/login/admin", "citizen@infraguard.example").status_code == 403
    assert _login(client, "/auth/login/worker", "citizen@infraguard.example").status_code == 403
    # Worker trying to sign in on Admin portal must be rejected with 403
    assert _login(client, "/auth/login/admin", "worker@infraguard.example").status_code == 403


def test_unauthenticated_visitors_cannot_access_protected_records(client, seeded_users):
    for path, expected_login in (
        ("/citizen/dashboard", "/auth/login/citizen"),
        ("/worker/dashboard", "/auth/login/worker"),
        ("/admin/dashboard", "/auth/login/admin"),
        ("/auth/profile", "/auth/login"),
        ("/auth/change-password", "/auth/login"),
        ("/files/complaint-photo/1", "/auth/login"),
    ):
        resp = client.get(path, follow_redirects=False)
        assert resp.status_code == 302
        assert expected_login in resp.headers["Location"]


def test_workers_cannot_view_or_modify_unassigned_tasks_and_no_citizen_pii(client, seeded_users):
    citizen = seeded_users["citizen"]
    citizen.phone = "+1-555-7788"
    admin = seeded_users["admin"]
    wp1 = seeded_users["worker_profile"]
    _worker2, _wp2 = _create_second_worker()

    complaint = Complaint(
        reference_code="IG-SEC-TASK1",
        reporter_id=citizen.id,
        title="Broken storm grate",
        description="Needs grate replacement.",
        category=ComplaintCategory.BROKEN_MANHOLE,
        priority=PriorityLevel.HIGH,
        status=ComplaintStatus.ASSIGNED,
        latitude=31.52,
        longitude=74.35,
        address_text="77 Pine Street",
    )
    db.session.add(complaint)
    db.session.flush()

    assignment = Assignment(
        complaint_id=complaint.id,
        worker_profile_id=wp1.id,
        assigned_by_admin_id=admin.id,
        instructions="Replace cover and inspect chamber.",
        is_active=True,
    )
    db.session.add(assignment)
    db.session.commit()

    # Worker 2 (unassigned) cannot view or modify Worker 1's task
    assert _login(client, "/auth/login/worker", "worker2@infraguard.example").status_code == 302
    assert client.get(f"/worker/tasks/{assignment.id}").status_code == 403
    assert (
        client.post(
            f"/worker/tasks/{assignment.id}/progress",
            data={"update_summary": "Unauthorized edit", "percent_complete": "90"},
        ).status_code
        == 403
    )

    client.post("/auth/logout")

    # Worker 1 (assigned) CAN view task, but MUST NOT see citizen email or phone
    assert _login(client, "/auth/login/worker", "worker@infraguard.example").status_code == 302
    task_resp = client.get(f"/worker/tasks/{assignment.id}")
    assert task_resp.status_code == 200
    body = task_resp.get_data(as_text=True)
    assert "IG-SEC-TASK1" in body
    assert citizen.email not in body
    assert "+1-555-7788" not in body


def test_citizens_cannot_retrieve_other_citizens_private_complaints(client, seeded_users):
    citizen1 = seeded_users["citizen"]
    citizen2 = _create_second_citizen()

    private_complaint = Complaint(
        reference_code="IG-PRIV-001",
        reporter_id=citizen1.id,
        title="Private lane pothole",
        description="Reported by citizen 1.",
        category=ComplaintCategory.POTHOLE,
        priority=PriorityLevel.MEDIUM,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.52,
        longitude=74.35,
        address_text="12 Cedar St",
    )
    db.session.add(private_complaint)
    db.session.commit()

    # Citizen 2 cannot access Citizen 1's complaint (non-disclosing 404)
    assert _login(client, "/auth/login/citizen", citizen2.email).status_code == 302
    assert client.get(f"/citizen/complaints/{private_complaint.id}").status_code == 404

    # Once Citizen 2 is explicitly linked, access is permitted
    db.session.add(
        LinkedComplaintReporter(complaint_id=private_complaint.id, user_id=citizen2.id)
    )
    db.session.commit()
    assert client.get(f"/citizen/complaints/{private_complaint.id}").status_code == 200


def test_public_registration_cannot_create_privileged_accounts(client, app):
    # Attempt to inject role='admin' and is_active_account via manipulated POST payload
    resp = client.post(
        "/auth/register",
        data={
            "full_name": "Escalation Attempt",
            "email": "attacker@infraguard.example",
            "phone": "555-0000",
            "password": "StrongPassword99",
            "confirm_password": "StrongPassword99",
            "role": "admin",
        },
        follow_redirects=False,
    )
    assert resp.status_code == 302
    created = User.query.filter_by(email="attacker@infraguard.example").first()
    assert created is not None
    assert created.role == UserRole.CITIZEN
    assert client.get("/admin/dashboard").status_code == 403


def test_invalid_csrf_requests_are_rejected():
    csrf_app = create_app("testing")
    csrf_app.config["WTF_CSRF_ENABLED"] = True
    with csrf_app.app_context():
        db.create_all()
        csrf_client = csrf_app.test_client()

        # POST to register without CSRF token must fail (400 Bad Request)
        resp = csrf_client.post(
            "/auth/register",
            data={
                "full_name": "No CSRF User",
                "email": "nocsrf@infraguard.example",
                "password": "StrongPassword99",
                "confirm_password": "StrongPassword99",
            },
        )
        assert resp.status_code == 400
        assert User.query.filter_by(email="nocsrf@infraguard.example").first() is None
        db.drop_all()


def test_passwords_stored_securely_with_scrypt(app):
    u1 = User(full_name="Hash A", email="hasha@infraguard.example", role=UserRole.CITIZEN)
    u2 = User(full_name="Hash B", email="hashb@infraguard.example", role=UserRole.CITIZEN)
    u1.set_password("SameSecret#2026")
    u2.set_password("SameSecret#2026")

    assert u1.password_hash.startswith("scrypt:")
    assert "SameSecret#2026" not in u1.password_hash
    # Unique per-password salts must produce distinct hashes
    assert u1.password_hash != u2.password_hash
    assert u1.check_password("SameSecret#2026") is True
    assert u1.check_password("WrongPassword") is False


def test_unauthorized_file_downloads_are_rejected(client, app, seeded_users):
    citizen1 = seeded_users["citizen"]
    citizen2 = _create_second_citizen()
    admin = seeded_users["admin"]
    worker = seeded_users["worker"]

    complaint = Complaint(
        reference_code="IG-FILE-001",
        reporter_id=citizen1.id,
        title="Drainage photo test",
        description="Testing private file serving.",
        category=ComplaintCategory.BLOCKED_DRAIN,
        priority=PriorityLevel.MEDIUM,
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.52,
        longitude=74.35,
        address_text="10 River Rd",
    )
    db.session.add(complaint)
    db.session.flush()

    photo_filename = "test_private_complaint.png"
    photo_path = Path(app.config["COMPLAINT_UPLOAD_DIR"]) / photo_filename
    photo_path.write_bytes(b"\x89PNG\r\n\x1a\nFAKEPNGDATA")

    evidence_filename = "test_private_evidence.png"
    evidence_path = Path(app.config["EVIDENCE_UPLOAD_DIR"]) / evidence_filename
    evidence_path.write_bytes(b"\x89PNG\r\n\x1a\nFAKEEVDDATA")

    try:
        photo = ComplaintPhotograph(
            complaint_id=complaint.id,
            uploaded_by_id=citizen1.id,
            stored_filename=photo_filename,
            original_filename="pothole.png",
            mime_type="image/png",
            file_size_bytes=20,
            sha256_hash="0" * 64,
        )
        evidence = RepairEvidence(
            complaint_id=complaint.id,
            uploaded_by_worker_id=worker.id,
            stored_filename=evidence_filename,
            original_filename="fixed.png",
            mime_type="image/png",
            file_size_bytes=20,
        )
        db.session.add_all([photo, evidence])
        db.session.commit()

        # Unauthenticated download redirected to login
        assert client.get(f"/files/complaint-photo/{photo.id}").status_code == 302
        assert client.get(f"/files/repair-evidence/{evidence.id}").status_code == 302

        # Other citizen rejected with 403
        assert _login(client, "/auth/login/citizen", citizen2.email).status_code == 302
        assert client.get(f"/files/complaint-photo/{photo.id}").status_code == 403
        assert client.get(f"/files/repair-evidence/{evidence.id}").status_code == 403
        client.post("/auth/logout")

        # Owner citizen permitted with private no-store cache headers
        assert _login(client, "/auth/login/citizen", citizen1.email).status_code == 302
        ok_resp = client.get(f"/files/complaint-photo/{photo.id}")
        assert ok_resp.status_code == 200
        assert "no-store" in ok_resp.headers.get("Cache-Control", "")
        ok_resp.close()
        client.post("/auth/logout")

        # Admin permitted
        assert _login(client, "/auth/login/admin", admin.email).status_code == 302
        admin_resp = client.get(f"/files/repair-evidence/{evidence.id}")
        assert admin_resp.status_code == 200
        admin_resp.close()
    finally:
        photo_path.unlink(missing_ok=True)
        evidence_path.unlink(missing_ok=True)


def test_single_use_password_reset_token_and_session_expiration(client, app, seeded_users):
    citizen = seeded_users["citizen"]
    raw_token = "test-single-use-reset-token-987654321"
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    db.session.add(
        PasswordResetToken(
            user_id=citizen.id,
            token_hash=token_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=20),
        )
    )
    db.session.commit()

    # First use succeeds and updates password
    resp = client.post(
        f"/auth/reset-password/{raw_token}",
        data={"password": "NewSecurePassword99", "confirm_password": "NewSecurePassword99"},
        follow_redirects=False,
    )
    assert resp.status_code == 302
    assert "/auth/login/citizen" in resp.headers["Location"]

    # Reusing the same token must be rejected
    reuse_resp = client.get(f"/auth/reset-password/{raw_token}", follow_redirects=False)
    assert reuse_resp.status_code == 302
    assert "/auth/forgot-password" in reuse_resp.headers["Location"]

    # Sign in with new password and simulate inactivity timeout
    assert _login(client, "/auth/login/citizen", citizen.email, "NewSecurePassword99").status_code == 302
    with client.session_transaction() as sess:
        sess["last_activity_ts"] = int(time.time()) - 7200  # 2 hours ago

    expired_resp = client.get("/citizen/dashboard", follow_redirects=False)
    assert expired_resp.status_code == 302
    assert "/auth/session-expired" in expired_resp.headers["Location"]


def test_security_headers_and_csp_present(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert "default-src 'self'" in resp.headers.get("Content-Security-Policy", "")
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "SAMEORIGIN"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
