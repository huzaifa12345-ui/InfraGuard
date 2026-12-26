"""Security audit, file upload defense, duplicate stress, and production config tests."""

from __future__ import annotations

from io import BytesIO

import pytest
from PIL import Image

from app import create_app
from app.models.base import UserRole
from app.models.user import User
from app.storage.local_storage import LocalStorageBackend
from config import ProductionConfig
from extensions import db


def _valid_png() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (40, 40), color=(23, 107, 101)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def sec_env(tmp_path):
    app = create_app("testing")
    app.config["LOCAL_UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    app.config["MAX_CONTENT_LENGTH"] = 512 * 1024  # 512 KB for oversized upload test
    with app.app_context():
        db.create_all()
        admin = User(
            full_name="Security Admin",
            email="secadmin@example.com",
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
            json={"email": "secadmin@example.com", "password": "AdminPass123!"},
        ).get_json()["data"]["access_token"]
        c1_tok = client.post(
            "/api/v1/auth/register",
            json={"full_name": "Sec Citizen", "email": "seccitizen@example.com", "password": "Password123!"},
        ).get_json()["data"]["access_token"]

        yield (
            app,
            client,
            tmp_path,
            {"Authorization": f"Bearer {admin_tok}"},
            {"Authorization": f"Bearer {c1_tok}"},
        )
        db.session.remove()
        db.drop_all()


def test_security_headers_and_token_expiration_tampering(sec_env):
    app, client, _, _, c1_h = sec_env

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.headers.get("X-Content-Type-Options") == "nosniff"
    assert health.headers.get("X-Frame-Options") == "DENY"
    assert health.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert health.headers.get("Cache-Control") == "no-store"

    # Tampered token rejected
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": "Bearer tampered.invalid.token"}).status_code
        == 401
    )

    # Expired token rejected
    app.config["AUTH_TOKEN_MAX_AGE_SECONDS"] = -1
    assert client.get("/api/v1/auth/me", headers=c1_h).status_code == 401
    app.config["AUTH_TOKEN_MAX_AGE_SECONDS"] = 86400


def test_sqli_path_traversal_and_upload_attacks(sec_env):
    _, client, tmp_path, _, c1_h = sec_env

    # SQL injection attempts safely handled (no 500 traceback, no bypass)
    sqli_track = client.get("/api/v1/complaints/track/' OR '1'='1")
    assert sqli_track.status_code == 404
    assert "traceback" not in sqli_track.text.lower()

    sqli_login = client.post(
        "/api/v1/auth/login",
        json={"email": "secadmin@example.com' OR '1'='1", "password": "x"},
    )
    assert sqli_login.status_code in (401, 422)

    # Storage backend blocks path traversal directly
    storage = LocalStorageBackend(root_dir=str(tmp_path / "isolated"))
    with pytest.raises(ValueError):
        storage.read("../../windows/win.ini")

    # Create valid complaint first
    created = client.post(
        "/api/v1/complaints",
        headers=c1_h,
        json={
            "title": "Road crack near Park Street",
            "description": "Long asphalt crack expanding near Park Street pedestrian crossing.",
            "category": "road_repair",
            "issue_type": "road_crack",
            "priority": "medium",
            "latitude": 31.5204,
            "longitude": 74.3587,
        },
    )
    assert created.status_code == 201
    code = created.get_json()["data"]["complaint_code"]

    # Attack 1: Empty file
    assert (
        client.post(
            f"/api/v1/complaints/{code}/images",
            headers=c1_h,
            data={"image": (BytesIO(b""), "empty.png")},
            content_type="multipart/form-data",
        ).status_code
        == 422
    )

    # Attack 2: XSS script disguised with .png extension
    assert (
        client.post(
            f"/api/v1/complaints/{code}/images",
            headers=c1_h,
            data={"image": (BytesIO(b"<script>alert(1)</script>"), "xss.png")},
            content_type="multipart/form-data",
        ).status_code
        == 422
    )

    # Attack 3: Corrupted PNG header
    assert (
        client.post(
            f"/api/v1/complaints/{code}/images",
            headers=c1_h,
            data={"image": (BytesIO(b"\x89PNG\r\n\x1a\ncorrupteddata"), "corrupt.png")},
            content_type="multipart/form-data",
        ).status_code
        == 422
    )

    # Attack 4: Oversized file (> 512 KB configured limit)
    oversized = client.post(
        f"/api/v1/complaints/{code}/images",
        headers=c1_h,
        data={"image": (BytesIO(b"\x00" * (600 * 1024)), "huge.png")},
        content_type="multipart/form-data",
    )
    assert oversized.status_code in (413, 422)

    # Attack 5: Dangerous traversal filename with valid PNG is sanitized safely
    safe_upload = client.post(
        f"/api/v1/complaints/{code}/images",
        headers=c1_h,
        data={"image": (BytesIO(_valid_png()), "../../evil_shell.png")},
        content_type="multipart/form-data",
    )
    assert safe_upload.status_code == 201


def test_csv_formula_injection_and_duplicate_distance_boundary(sec_env):
    _, client, _, admin_h, c1_h = sec_env

    # Submit complaint with spreadsheet formula payload in title
    r1 = client.post(
        "/api/v1/complaints",
        headers=c1_h,
        json={
            "title": "=HYPERLINK(\"http://evil.example\",\"pothole\")",
            "description": "Large pothole on Canal Road requiring asphalt resurfacing.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.5204,
            "longitude": 74.3587,
        },
    )
    assert r1.status_code == 201

    csv_res = client.get("/api/v1/reports/complaints.csv", headers=admin_h)
    assert csv_res.status_code == 200
    # Formula prefix must be neutralized with leading single quote
    assert "'=HYPERLINK" in csv_res.text

    # Same issue > 100m away (~155m north: +0.0014 deg lat) must NOT be blocked
    far_check = client.post(
        "/api/v1/complaints/check-duplicate",
        headers=c1_h,
        json={
            "title": "=HYPERLINK(\"http://evil.example\",\"pothole\")",
            "description": "Large pothole on Canal Road requiring asphalt resurfacing.",
            "category": "road_repair",
            "issue_type": "pothole",
            "priority": "high",
            "latitude": 31.5218,
            "longitude": 74.3587,
        },
    )
    assert far_check.status_code == 200
    assert far_check.get_json()["data"]["is_duplicate"] is False


def test_production_config_validation_rejects_insecure_defaults(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "change-me-weak")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///infraguard.db")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        ProductionConfig.validate()

    monkeypatch.setenv("SECRET_KEY", "a-very-strong-random-production-secret-key-64chars")
    with pytest.raises(RuntimeError, match="SQLite"):
        ProductionConfig.validate()
