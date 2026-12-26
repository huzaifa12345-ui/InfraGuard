"""Health and readiness check endpoints."""

from __future__ import annotations

from flask import Blueprint, current_app
from sqlalchemy import text

from extensions import db
from app.utils.responses import error_response, success_response

health_bp = Blueprint("health", __name__, url_prefix="/api/v1/health")


@health_bp.get("")
@health_bp.get("/")
def health_check():
    """Verify API availability and live database connectivity."""
    db_status = "connected"
    dialect = db.engine.dialect.name
    try:
        db.session.execute(text("SELECT 1"))
    except Exception as exc:
        current_app.logger.error("Database health check failed: %s", exc)
        return error_response(
            code="DATABASE_UNAVAILABLE",
            message="API is running but database connectivity check failed.",
            status_code=503,
            details={"database": "disconnected", "dialect": dialect},
        )

    return success_response(
        data={
            "status": "healthy",
            "service": current_app.config.get("APP_NAME", "InfraGuard API"),
            "app_version": current_app.config.get("APP_VERSION", "0.1.0"),
            "environment": current_app.config.get("ENV_NAME", "development"),
            "database": {
                "status": db_status,
                "dialect": dialect,
            },
            "storage_backend": current_app.config.get("STORAGE_BACKEND", "local"),
        },
        message="InfraGuard API is healthy.",
    )
