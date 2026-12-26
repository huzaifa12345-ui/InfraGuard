"""Blueprint registration for all versioned /api/v1/ endpoints."""

from __future__ import annotations

from flask import Flask

from app.routes.admin import admin_bp
from app.routes.analytics import analytics_bp
from app.routes.assignments import assignments_bp
from app.routes.auth import auth_bp
from app.routes.complaints import complaints_bp
from app.routes.contact import contact_bp
from app.routes.health import health_bp
from app.routes.ml import ml_bp
from app.routes.notifications import notifications_bp
from app.routes.reports import reports_bp
from app.routes.users import users_bp
from app.routes.workers import workers_bp


ALL_BLUEPRINTS = (
    health_bp,
    auth_bp,
    users_bp,
    complaints_bp,
    contact_bp,
    workers_bp,
    assignments_bp,
    notifications_bp,
    admin_bp,
    analytics_bp,
    reports_bp,
    ml_bp,
)


def register_blueprints(app: Flask) -> None:
    """Register all v1 API blueprints on the Flask application."""
    for bp in ALL_BLUEPRINTS:
        app.register_blueprint(bp)
