"""InfraGuard Flask Application Factory."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

import click
from flask import Flask, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, logout_user
from sqlalchemy import event
from sqlalchemy.engine import Engine

from app.config import CONFIG_MAP
from app.extensions import csrf, db, limiter, login_manager, migrate


def _register_sqlite_foreign_keys() -> None:
    """Enforce SQLite foreign key constraints on every DB-API connection."""

    @event.listens_for(Engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        module_name = type(dbapi_connection).__module__
        if "sqlite3" in module_name:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()


_SQLITE_PRAGMA_REGISTERED = False


def _role_login_endpoint_for_path(path: str) -> str:
    if path.startswith("/admin"):
        return "auth.login_admin"
    if path.startswith("/worker"):
        return "auth.login_worker"
    if path.startswith("/citizen"):
        return "auth.login_citizen"
    return "auth.login"


def create_app(
    config_name: str | None = None,
    config_overrides: dict | None = None,
) -> Flask:
    """Create and configure the InfraGuard Flask application."""
    global _SQLITE_PRAGMA_REGISTERED

    env = (config_name or os.getenv("FLASK_ENV", "development")).lower()
    config_cls = CONFIG_MAP.get(env, CONFIG_MAP["development"])

    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(config_cls)
    if config_overrides:
        app.config.update(config_overrides)

    if env == "production":
        app.config["DEBUG"] = False

    # Ensure runtime directories exist
    for folder in (
        Path(app.config["UPLOAD_ROOT"]),
        Path(app.config["COMPLAINT_UPLOAD_DIR"]),
        Path(app.config["EVIDENCE_UPLOAD_DIR"]),
        Path(app.root_path).parent / "instance" / "database",
    ):
        folder.mkdir(parents=True, exist_ok=True)

    # Initialize extensions
    db.init_app(app)
    migrate.init_app(app, db)
    login_manager.init_app(app)
    csrf.init_app(app)
    limiter.init_app(app)

    @login_manager.unauthorized_handler
    def _unauthorized():
        login_endpoint = _role_login_endpoint_for_path(request.path)
        flash("Please sign in to access this workspace.", "info")
        return redirect(url_for(login_endpoint, next=request.path))

    if not _SQLITE_PRAGMA_REGISTERED:
        _register_sqlite_foreign_keys()
        _SQLITE_PRAGMA_REGISTERED = True

    # Import models so Alembic / Flask-Migrate detects every table
    with app.app_context():
        from app import models as _models  # noqa: F401

    # Register role-separated blueprints
    from app.admin import admin_bp
    from app.auth import auth_bp
    from app.citizen import citizen_bp
    from app.public import public_bp
    from app.worker import worker_bp

    app.register_blueprint(public_bp)
    app.register_blueprint(auth_bp, url_prefix="/auth")
    app.register_blueprint(citizen_bp, url_prefix="/citizen")
    app.register_blueprint(admin_bp, url_prefix="/admin")
    app.register_blueprint(worker_bp, url_prefix="/worker")

    # Server-side session inactivity expiration
    @app.before_request
    def _enforce_session_timeout():
        if not current_user.is_authenticated:
            return None

        now_ts = int(datetime.now(timezone.utc).timestamp())
        last_ts = session.get("last_activity_ts")
        timeout_seconds = int(app.config.get("SESSION_INACTIVITY_MINUTES", 45)) * 60

        if last_ts is not None and (now_ts - int(last_ts)) > timeout_seconds:
            logout_user()
            session.clear()
            return redirect(url_for("auth.session_expired"))

        session["last_activity_ts"] = now_ts
        return None

    # Security response headers & Content Security Policy
    csp_policy = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com; "
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org; "
        "connect-src 'self'; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "form-action 'self'; "
        "frame-ancestors 'self';"
    )

    @app.after_request
    def _apply_security_headers(response):
        response.headers.setdefault("Content-Security-Policy", csp_policy)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(self), geolocation=(self), microphone=()"
        )
        if request.is_secure or app.config.get("HTTPS_ENABLED"):
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    # Global template context & configured timezone formatting filter
    @app.template_filter("local_dt")
    def _format_local_dt(dt_value, fmt: str = "%Y-%m-%d %H:%M"):
        if dt_value is None:
            return ""
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        tz_name = app.config.get("DISPLAY_TIMEZONE", "UTC")
        try:
            tz = ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, Exception):
            tz = timezone.utc
            tz_name = "UTC"
        val = dt_value if dt_value.tzinfo is not None else dt_value.replace(tzinfo=timezone.utc)
        return f"{val.astimezone(tz).strftime(fmt)} {tz_name}"

    @app.context_processor
    def _inject_globals():
        from app.models.engagement import Notification

        social_links = []
        if app.config.get("SOCIAL_GITHUB_URL"):
            social_links.append(("GitHub", app.config["SOCIAL_GITHUB_URL"], "github"))
        if app.config.get("SOCIAL_LINKEDIN_URL"):
            social_links.append(("LinkedIn", app.config["SOCIAL_LINKEDIN_URL"], "linkedin"))

        unread_notifs = 0
        if current_user.is_authenticated:
            unread_notifs = Notification.query.filter_by(
                recipient_id=current_user.id, is_read=False
            ).count()

        return {
            "APP_NAME": app.config["APP_NAME"],
            "APP_TAGLINE": app.config["APP_TAGLINE"],
            "APP_VERSION": app.config["APP_VERSION"],
            "DEMO_MODE": app.config["DEMO_MODE"],
            "SERVICE_AREA": app.config["SERVICE_AREA"],
            "SUPPORT_EMAIL": app.config["SUPPORT_EMAIL"],
            "SOCIAL_LINKS": social_links,
            "CURRENT_YEAR": datetime.now(timezone.utc).year,
            "NAV_UNREAD_COUNT": unread_notifs,
        }

    # Secure CLI command for creating the initial Administrator (never public web signup)
    @app.cli.command("create-admin")
    @click.option("--email", envvar="ADMIN_EMAIL", prompt=True, help="Administrator email.")
    @click.option("--name", envvar="ADMIN_FULL_NAME", prompt="Full name", help="Administrator full name.")
    @click.option(
        "--password",
        envvar="ADMIN_PASSWORD",
        prompt=True,
        hide_input=True,
        confirmation_prompt=True,
        help="Strong administrator password (min 8 chars, letters + digits).",
    )
    def create_admin_cli(email: str, name: str, password: str) -> None:
        """Create an authorized Administrator account via CLI or environment variables."""
        from app.models.constants import UserRole
        from app.models.user import User
        from app.services.audit import log_audit_event

        clean_email = email.strip().lower()
        if len(password) < 8:
            raise click.ClickException("Password must be at least 8 characters long.")

        if User.query.filter_by(email=clean_email).first():
            raise click.ClickException(f"An account with email {clean_email} already exists.")

        admin_user = User(
            full_name=name.strip(),
            email=clean_email,
            role=UserRole.ADMIN,
            is_active_account=True,
            is_demo_account=False,
        )
        admin_user.set_password(password)
        db.session.add(admin_user)
        db.session.commit()

        log_audit_event(
            actor_id=admin_user.id,
            action="cli.create_admin",
            target_type="user",
            target_id=admin_user.id,
            details="Administrator account provisioned via CLI.",
        )
        click.echo(f"Administrator account created for {clean_email}.")

    # Accessible branded error pages (never leak stack traces or internal paths)
    @app.errorhandler(400)
    def bad_request(_err):
        return render_template("errors/400.html"), 400

    @app.errorhandler(403)
    def forbidden(_err):
        return render_template("errors/403.html"), 403

    @app.errorhandler(404)
    def not_found(_err):
        return render_template("errors/404.html"), 404

    @app.errorhandler(413)
    def payload_too_large(_err):
        return render_template("errors/413.html"), 413

    @app.errorhandler(429)
    def rate_limited(_err):
        return render_template("errors/429.html"), 429

    @app.errorhandler(500)
    def internal_error(_err):
        db.session.rollback()
        return render_template("errors/500.html"), 500

    return app
