"""InfraGuard Flask Application Factory."""

from __future__ import annotations

import logging
from pathlib import Path

from flask import Flask
from sqlalchemy import event
from sqlalchemy.engine import Engine

from config import get_config
from extensions import cors, db, limiter, migrate


def _configure_logging(app: Flask) -> None:
    level_name = app.config.get("LOG_LEVEL", "INFO")
    level = getattr(logging, level_name, logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    app.logger.setLevel(level)


def _enable_sqlite_foreign_keys() -> None:
    """Enforce foreign key constraints on SQLite connections."""

    @event.listens_for(Engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        module_name = type(dbapi_connection).__module__
        if "sqlite3" in module_name:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()


def _register_cli_commands(app: Flask) -> None:
    """Register non-destructive database initialization and secure admin CLI commands."""
    import click
    from sqlalchemy import select
    from app.models.base import UserRole
    from app.models.user import User
    from app.services.audit_service import record_audit_event

    @app.cli.command("init-db")
    def init_db_command() -> None:
        """Create database tables if they do not already exist."""
        db.create_all()
        app.logger.info("Database tables verified/created successfully.")

    @app.cli.command("create-admin")
    @click.option("--name", required=True, help="Administrator full name.")
    @click.option("--email", required=True, help="Administrator email address.")
    @click.option("--password", required=True, help="Strong initial password (min 8 chars).")
    def create_admin_command(name: str, email: str, password: str) -> None:
        """One-time secure CLI command to create an initial Administrator account."""
        if len(password) < 8:
            raise click.BadParameter("Password must be at least 8 characters long.")
        normalized = email.strip().lower()
        existing = db.session.execute(
            select(User).where(User.email == normalized)
        ).scalar_one_or_none()
        if existing is not None:
            click.echo(f"Account '{normalized}' already exists (role={existing.role}). Aborting.")
            raise SystemExit(1)

        admin = User(
            full_name=name.strip(),
            email=normalized,
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        admin.set_password(password)
        db.session.add(admin)
        db.session.flush()
        record_audit_event(
            action="admin.cli_created",
            entity_type="user",
            entity_id=admin.id,
            actor_id=admin.id,
            metadata={"role": UserRole.ADMIN},
        )
        db.session.commit()
        click.echo(f"Administrator account created successfully: {admin.email} (id={admin.id})")


def create_app(env_name: str | None = None) -> Flask:
    """Create and configure the Flask application instance."""
    app = Flask(__name__, instance_relative_config=True)
    config_cls = get_config(env_name)
    app.config.from_object(config_cls)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    if app.config.get("STORAGE_BACKEND") == "local":
        Path(app.config["LOCAL_UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)

    _configure_logging(app)
    _enable_sqlite_foreign_keys()

    # Initialize extensions
    db.init_app(app)
    migrate.init_app(app, db, render_as_batch=True)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )
    limiter.init_app(app)

    # Import models so SQLAlchemy and Alembic discover all tables
    from app import models  # noqa: F401

    # Register centralized error handlers & security response headers
    from app.middleware.error_handler import register_error_handlers

    register_error_handlers(app)

    @app.after_request
    def _apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if response.mimetype == "application/json" or "/images/" in str(response.headers.get("Content-Disposition", "")):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    # Register versioned API blueprints
    from app.routes import register_blueprints

    register_blueprints(app)

    _register_cli_commands(app)

    app.logger.info(
        "InfraGuard initialized [env=%s, db_dialect=%s]",
        app.config.get("ENV_NAME", "unknown"),
        app.config["SQLALCHEMY_DATABASE_URI"].split(":", 1)[0],
    )
    return app
