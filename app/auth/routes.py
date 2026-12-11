"""Authentication, password recovery, profile, and session security routes."""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from flask import current_app, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, login_required, login_user, logout_user

from app.auth import auth_bp
from app.auth.forms import (
    ChangePasswordForm,
    CitizenRegistrationForm,
    ForgotPasswordForm,
    LoginForm,
    ProfileForm,
    ResetPasswordForm,
)
from app.extensions import db, limiter
from app.models.constants import UserRole
from app.models.user import PasswordResetToken, User
from app.services.audit import log_audit_event
from app.services.email_service import is_smtp_configured, send_password_reset_email


def _is_safe_redirect(target: str | None) -> bool:
    if not target:
        return False
    parsed = urlparse(target)
    return (
        not parsed.netloc
        and not parsed.scheme
        and target.startswith("/")
        and not target.startswith("//")
    )


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _establish_authenticated_session(user: User, remember: bool = False) -> None:
    """Clear any pre-existing session state before establishing an authenticated session."""
    session.clear()
    login_user(user, remember=remember)
    session.permanent = True
    session["last_activity_ts"] = int(datetime.now(timezone.utc).timestamp())
    session["auth_role"] = user.role


def _handle_role_login(expected_role: str | None = None):
    if current_user.is_authenticated:
        return redirect(url_for(current_user.dashboard_endpoint()))

    form = LoginForm()
    portal_role = expected_role or (request.args.get("role") or "").strip().lower()
    if portal_role not in (UserRole.CITIZEN, UserRole.WORKER, UserRole.ADMIN):
        portal_role = ""

    if form.validate_on_submit():
        email = form.email.data.strip().lower()
        user = User.query.filter_by(email=email).first()

        if user is None or not user.check_password(form.password.data):
            log_audit_event(
                actor_id=user.id if user else None,
                action="auth.login_failed",
                target_type="user",
                target_id=user.id if user else "unknown",
                details=f"Failed login attempt on portal={portal_role or 'general'}.",
            )
            flash("Invalid email address or password.", "danger")
            return (
                render_template("auth/login.html", form=form, requested_role=portal_role),
                401,
            )

        if expected_role and user.role != expected_role:
            log_audit_event(
                actor_id=user.id,
                action="auth.login_role_mismatch",
                target_type="user",
                target_id=user.id,
                details=f"Account role={user.role} attempted login on {expected_role} portal.",
            )
            flash(
                f"This account is not authorized for the {expected_role.capitalize()} sign-in portal.",
                "danger",
            )
            return (
                render_template("auth/login.html", form=form, requested_role=portal_role),
                403,
            )

        if not user.is_active_account:
            log_audit_event(
                actor_id=user.id,
                action="auth.login_inactive",
                target_type="user",
                target_id=user.id,
                details="Deactivated account attempted sign-in.",
            )
            flash("This account is currently deactivated. Contact an administrator.", "warning")
            return (
                render_template("auth/login.html", form=form, requested_role=portal_role),
                403,
            )

        _establish_authenticated_session(user, remember=form.remember_me.data)
        user.last_login_at = datetime.now(timezone.utc)
        db.session.commit()

        log_audit_event(
            actor_id=user.id,
            action="auth.login_success",
            target_type="user",
            target_id=user.id,
            details=f"Signed in with role={user.role}.",
        )

        next_page = request.args.get("next")
        if _is_safe_redirect(next_page):
            return redirect(next_page)
        return redirect(url_for(user.dashboard_endpoint()))

    return render_template("auth/login.html", form=form, requested_role=portal_role)


@auth_bp.route("/login", methods=["GET", "POST"])
@limiter.limit("10 per minute", methods=["POST"])
def login():
    return _handle_role_login(expected_role=None)


@auth_bp.route("/login/citizen", methods=["GET", "POST"])
@limiter.limit("10 per minute", methods=["POST"])
def login_citizen():
    return _handle_role_login(expected_role=UserRole.CITIZEN)


@auth_bp.route("/login/worker", methods=["GET", "POST"])
@limiter.limit("10 per minute", methods=["POST"])
def login_worker():
    return _handle_role_login(expected_role=UserRole.WORKER)


@auth_bp.route("/login/admin", methods=["GET", "POST"])
@limiter.limit("10 per minute", methods=["POST"])
def login_admin():
    return _handle_role_login(expected_role=UserRole.ADMIN)


@auth_bp.route("/register", methods=["GET", "POST"])
@limiter.limit("10 per minute", methods=["POST"])
def register():
    """Public registration strictly limited to Citizen accounts."""
    if current_user.is_authenticated:
        return redirect(url_for(current_user.dashboard_endpoint()))

    form = CitizenRegistrationForm()
    if form.validate_on_submit():
        email = form.email.data.strip().lower()
        existing = User.query.filter_by(email=email).first()
        if existing:
            flash("An account with that email address already exists.", "warning")
            return render_template("auth/register.html", form=form), 409

        # Role is strictly hardcoded to CITIZEN regardless of any manipulated form payload
        user = User(
            full_name=form.full_name.data.strip(),
            email=email,
            phone=(form.phone.data or "").strip() or None,
            role=UserRole.CITIZEN,
            is_active_account=True,
        )
        user.set_password(form.password.data)
        db.session.add(user)
        db.session.commit()

        log_audit_event(
            actor_id=user.id,
            action="auth.register_citizen",
            target_type="user",
            target_id=user.id,
            details="New citizen account created via public registration.",
        )

        _establish_authenticated_session(user, remember=False)
        flash("Welcome to InfraGuard! Your citizen account is ready.", "success")
        return redirect(url_for("citizen.dashboard"))

    return render_template("auth/register.html", form=form)


@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    actor_id = current_user.id
    logout_user()
    session.clear()
    log_audit_event(
        actor_id=actor_id,
        action="auth.logout",
        target_type="user",
        target_id=actor_id,
        details="User signed out and session cleared.",
    )
    flash("You have been signed out safely.", "info")
    return redirect(url_for("public.index"))


@auth_bp.route("/forgot-password", methods=["GET", "POST"])
@limiter.limit("6 per hour", methods=["POST"])
def forgot_password():
    if current_user.is_authenticated:
        return redirect(url_for("auth.change_password"))

    form = ForgotPasswordForm()
    dev_reset_url = None
    smtp_ready = is_smtp_configured()

    if form.validate_on_submit():
        email = form.email.data.strip().lower()
        user = User.query.filter_by(email=email, is_active_account=True).first()

        if user is not None:
            # Invalidate prior unused tokens for this account
            now = datetime.now(timezone.utc)
            PasswordResetToken.query.filter_by(user_id=user.id, used_at=None).update(
                {"used_at": now}
            )

            raw_token = secrets.token_urlsafe(32)
            ttl_minutes = int(current_app.config.get("PASSWORD_RESET_TOKEN_MINUTES", 30))
            token_row = PasswordResetToken(
                user_id=user.id,
                token_hash=_hash_token(raw_token),
                expires_at=now + timedelta(minutes=ttl_minutes),
            )
            db.session.add(token_row)
            db.session.commit()

            reset_url = url_for("auth.reset_password", token=raw_token, _external=True)
            delivered = send_password_reset_email(user.email, reset_url)

            log_audit_event(
                actor_id=user.id,
                action="auth.password_reset_requested",
                target_type="user",
                target_id=user.id,
                details=f"Password reset token issued (smtp_delivered={delivered}).",
            )

            if not delivered and (current_app.debug or current_app.testing):
                dev_reset_url = reset_url

        flash(
            "If an active account matches that email, a single-use password reset link has been prepared.",
            "info",
        )
        return render_template(
            "auth/forgot_password.html",
            form=form,
            dev_reset_url=dev_reset_url,
            smtp_ready=smtp_ready,
        )

    return render_template(
        "auth/forgot_password.html",
        form=form,
        dev_reset_url=dev_reset_url,
        smtp_ready=smtp_ready,
    )


@auth_bp.route("/reset-password/<token>", methods=["GET", "POST"])
@limiter.limit("10 per hour", methods=["POST"])
def reset_password(token: str):
    if current_user.is_authenticated:
        return redirect(url_for("auth.change_password"))

    token_row = PasswordResetToken.query.filter_by(token_hash=_hash_token(token)).first()
    if token_row is None or not token_row.is_valid():
        flash(
            "This password reset link is invalid, expired, or has already been used. Please request a new one.",
            "danger",
        )
        return redirect(url_for("auth.forgot_password"))

    form = ResetPasswordForm()
    if form.validate_on_submit():
        user = token_row.user
        user.set_password(form.password.data)
        token_row.used_at = datetime.now(timezone.utc)
        db.session.commit()

        log_audit_event(
            actor_id=user.id,
            action="auth.password_reset_completed",
            target_type="user",
            target_id=user.id,
            details="Password reset completed using single-use token.",
        )

        flash("Your password has been reset. Please sign in with your new password.", "success")
        return redirect(url_for(f"auth.login_{user.role}"))

    return render_template("auth/reset_password.html", form=form)


@auth_bp.route("/change-password", methods=["GET", "POST"])
@login_required
def change_password():
    form = ChangePasswordForm()
    if form.validate_on_submit():
        if not current_user.check_password(form.current_password.data):
            log_audit_event(
                actor_id=current_user.id,
                action="auth.change_password_failed",
                target_type="user",
                target_id=current_user.id,
                details="Incorrect current password supplied.",
            )
            flash("Your current password is incorrect.", "danger")
            return render_template("auth/change_password.html", form=form), 400

        current_user.set_password(form.new_password.data)
        db.session.commit()

        # Refresh session state after password change
        user_ref = current_user._get_current_object()
        _establish_authenticated_session(user_ref, remember=False)

        log_audit_event(
            actor_id=user_ref.id,
            action="auth.change_password_success",
            target_type="user",
            target_id=user_ref.id,
            details="User updated account password.",
        )
        flash("Your password has been updated securely.", "success")
        return redirect(url_for("auth.profile"))

    return render_template("auth/change_password.html", form=form)


@auth_bp.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    form = ProfileForm(obj=current_user)
    if form.validate_on_submit():
        current_user.full_name = form.full_name.data.strip()
        current_user.phone = (form.phone.data or "").strip() or None
        db.session.commit()

        log_audit_event(
            actor_id=current_user.id,
            action="auth.profile_updated",
            target_type="user",
            target_id=current_user.id,
            details="User updated account profile details.",
        )
        flash("Account profile updated.", "success")
        return redirect(url_for("auth.profile"))

    return render_template("auth/profile.html", form=form)


@auth_bp.route("/session-expired")
def session_expired():
    return render_template("auth/session_expired.html")
