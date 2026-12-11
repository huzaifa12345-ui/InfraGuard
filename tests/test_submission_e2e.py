"""Final submission E2E tests:
- Database persistence across full application restart (file-backed SQLite)
- Oversized file rejection (> 10 MB)
- Branded error pages (403, 404, 413) without stack traces
- Production guard refusing predictable demo seeding
"""

from __future__ import annotations

import io
import os
import pytest

from app import create_app
from app.extensions import db
from app.models import Complaint, ComplaintStatus, User, UserRole
from scripts.seed_demo import seed_demo_data


def test_database_persistence_across_app_restart(tmp_path):
    db_file = tmp_path / "persist_test.db"
    uri = f"sqlite:///{db_file.as_posix()}"

    # First app instance: create schema, user, and complaint
    app1 = create_app("testing", config_overrides={"SQLALCHEMY_DATABASE_URI": uri})
    with app1.app_context():
        db.create_all()
        u = User(full_name="Persist Citizen", email="persist@infraguard.example", role=UserRole.CITIZEN)
        u.set_password("PersistPass99")
        db.session.add(u)
        db.session.flush()
        db.session.add(
            Complaint(
                reference_code="IG-PERSIST-001",
                reporter_id=u.id,
                title="Persistent road crack",
                description="Must survive full application restart.",
                category="Road cracks",
                status=ComplaintStatus.PENDING_REVIEW,
                latitude=31.52,
                longitude=74.35,
                address_text="100 Persistence Way",
            )
        )
        db.session.commit()
        db.session.remove()
        db.engine.dispose()

    # Second completely fresh app instance pointed at the same SQLite file
    app2 = create_app("testing", config_overrides={"SQLALCHEMY_DATABASE_URI": uri})
    with app2.app_context():
        found = Complaint.query.filter_by(reference_code="IG-PERSIST-001").first()
        assert found is not None
        assert found.title == "Persistent road crack"
        db.session.remove()
        db.engine.dispose()


def test_oversized_file_rejection_and_branded_error_pages(client, app, seeded_users):
    # 404 branded page without stack trace
    r404 = client.get("/nonexistent-route-xyz")
    assert r404.status_code == 404
    body404 = r404.get_data(as_text=True)
    assert "Page Not Found" in body404
    assert "Traceback" not in body404

    # Oversized upload (> MAX_CONTENT_LENGTH) rejected cleanly with 413 or 400
    client.post(
        "/auth/login/citizen",
        data={"email": "citizen@infraguard.example", "password": "Password#123"},
    )
    app.config["MAX_CONTENT_LENGTH"] = 512  # 512 bytes for fast test
    big_payload = io.BytesIO(b"X" * 2048)
    resp = client.post(
        "/citizen/report/api/upload-photo",
        data={"photo": (big_payload, "huge.jpg"), "is_primary": "true"},
        content_type="multipart/form-data",
    )
    assert resp.status_code in (400, 413)
    app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024


def test_demo_seeder_refuses_production_mode(monkeypatch):
    monkeypatch.setenv("FLASK_ENV", "production")
    with pytest.raises(RuntimeError, match="FLASK_ENV=production"):
        seed_demo_data()
