"""Authentication, profile management, session revocation, and password reset services."""

from __future__ import annotations

from flask import current_app
from sqlalchemy import select

from extensions import db
from app.middleware.auth import (
    decode_password_reset_token,
    generate_auth_token,
    generate_password_reset_token,
)
from app.models.base import UserRole
from app.models.user import User
from app.schemas.auth_schema import (
    ChangePasswordRequest,
    LoginRequest,
    PasswordResetConfirmSchema,
    PasswordResetRequestSchema,
    RegisterRequest,
    UpdateProfileRequest,
)
from app.services.audit_service import record_audit_event
from app.utils.exceptions import AuthenticationError, ConflictError


def register_citizen(payload: RegisterRequest) -> tuple[User, str]:
    """Publicly register a citizen account (workers/admins cannot self-register)."""
    normalized_email = payload.email.strip().lower()
    existing = db.session.execute(
        select(User).where(User.email == normalized_email)
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("An account with this email address already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        role=UserRole.CITIZEN,
        is_active=True,
    )
    user.set_password(payload.password)
    db.session.add(user)
    db.session.flush()

    record_audit_event(
        action="user.registered",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
        metadata={"role": user.role},
    )
    db.session.commit()

    token = generate_auth_token(user)
    return user, token


def authenticate_user(payload: LoginRequest) -> tuple[User, str]:
    """Verify credentials, record login security events, and return a signed bearer token."""
    normalized_email = payload.email.strip().lower()
    user = db.session.execute(
        select(User).where(User.email == normalized_email)
    ).scalar_one_or_none()

    if user is None or not user.check_password(payload.password):
        record_audit_event(
            action="auth.login_failed",
            entity_type="user",
            entity_id=user.id if user else None,
            actor_id=user.id if user else None,
            metadata={"reason": "invalid_credentials"},
        )
        db.session.commit()
        raise AuthenticationError("Invalid email or password.")

    if not user.is_active:
        record_audit_event(
            action="auth.login_blocked_inactive",
            entity_type="user",
            entity_id=user.id,
            actor_id=user.id,
        )
        db.session.commit()
        raise AuthenticationError("This account has been deactivated.")

    record_audit_event(
        action="auth.login_succeeded",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
        metadata={"role": user.role},
    )
    db.session.commit()

    token = generate_auth_token(user)
    return user, token


def logout_user(user: User) -> None:
    """Invalidate active tokens for this user by rotating token_version."""
    user.token_version += 1
    record_audit_event(
        action="auth.logout",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
    )
    db.session.commit()


def update_user_profile(user: User, payload: UpdateProfileRequest) -> User:
    """Update editable profile fields for the authenticated user."""
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip() or None

    record_audit_event(
        action="user.profile_updated",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
    )
    db.session.commit()
    return user


def change_user_password(user: User, payload: ChangePasswordRequest) -> str:
    """Verify current password, update hash, rotate token_version, and issue a fresh token."""
    if not user.check_password(payload.current_password):
        raise AuthenticationError("Current password is incorrect.")

    user.set_password(payload.new_password)
    user.token_version += 1
    record_audit_event(
        action="auth.password_changed",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
    )
    db.session.commit()
    return generate_auth_token(user)


def request_password_reset(payload: PasswordResetRequestSchema) -> dict:
    """Generate a password reset token for an active user without revealing account existence."""
    normalized_email = payload.email.strip().lower()
    user = db.session.execute(
        select(User).where(User.email == normalized_email, User.is_active.is_(True))
    ).scalar_one_or_none()

    response_data: dict = {"reset_requested": True}
    if user is not None:
        reset_token = generate_password_reset_token(user)
        record_audit_event(
            action="auth.password_reset_requested",
            entity_type="user",
            entity_id=user.id,
            actor_id=user.id,
        )
        db.session.commit()

        # In production, send reset_token via configured email/SMS provider.
        # Only return dev_reset_token when explicitly enabled for local development/testing.
        if current_app.config.get("ALLOW_DEV_RESET_TOKEN_RESPONSE", False):
            response_data["dev_reset_token"] = reset_token

    return response_data


def confirm_password_reset(payload: PasswordResetConfirmSchema) -> None:
    """Validate reset token, update password, and revoke prior sessions."""
    decoded = decode_password_reset_token(payload.token)
    user = db.session.get(User, decoded.get("user_id"))
    if user is None or not user.is_active or decoded.get("tv") != user.token_version:
        raise AuthenticationError("Password reset token is invalid or has already been used.")

    user.set_password(payload.new_password)
    user.token_version += 1
    record_audit_event(
        action="auth.password_reset_completed",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
    )
    db.session.commit()
