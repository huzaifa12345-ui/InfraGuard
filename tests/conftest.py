"""Pytest fixtures for InfraGuard automated testing."""

from __future__ import annotations

import pytest

from app import create_app
from app.extensions import db
from app.models import User, UserRole, WorkerProfile


@pytest.fixture()
def app():
    application = create_app("testing")
    with application.app_context():
        db.create_all()
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def seeded_users(app):
    citizen = User(
        full_name="Test Citizen",
        email="citizen@infraguard.example",
        role=UserRole.CITIZEN,
        is_active_account=True,
    )
    citizen.set_password("Password#123")

    admin = User(
        full_name="Test Admin",
        email="admin@infraguard.example",
        role=UserRole.ADMIN,
        is_active_account=True,
    )
    admin.set_password("Password#123")

    worker = User(
        full_name="Test Worker",
        email="worker@infraguard.example",
        role=UserRole.WORKER,
        is_active_account=True,
    )
    worker.set_password("Password#123")

    db.session.add_all([citizen, admin, worker])
    db.session.flush()

    worker_profile = WorkerProfile(
        user_id=worker.id,
        employee_code="WRK-TEST-01",
        specialization="Road Repair",
        service_zone="Test Sector",
        is_available=True,
    )
    db.session.add(worker_profile)
    db.session.commit()

    return {"citizen": citizen, "admin": admin, "worker": worker, "worker_profile": worker_profile}
