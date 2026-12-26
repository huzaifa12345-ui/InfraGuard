"""Signed bearer token authentication, session invalidation, and RBAC decorators."""

from __future__ import annotations

from functools import wraps
from typing import Callable

from flask import current_app, g, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from extensions import db
from app.models.user import User
from app.utils.exceptions import AuthenticationError, AuthorizationError


TOKEN_SALT = "infraguard-auth-v1"
RESET_SALT = "infraguard-password-reset-v1"


def _get_serializer(salt: str = TOKEN_SALT) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=salt)


def generate_auth_token(user: User) -> str:
    """Create a signed, time-limited bearer token bound to user.token_version."""
    serializer = _get_serializer(TOKEN_SALT)
    return serializer.dumps({"user_id": user.id, "role": user.role, "tv": user.token_version})


def decode_auth_token(token: str) -> dict:
    """Validate and decode a signed bearer token."""
    serializer = _get_serializer(TOKEN_SALT)
    max_age = current_app.config.get("AUTH_TOKEN_MAX_AGE_SECONDS", 86400)
    try:
        return serializer.loads(token, max_age=max_age)
    except SignatureExpired as exc:
        raise AuthenticationError("Authentication token has expired.") from exc
    except BadSignature as exc:
        raise AuthenticationError("Invalid authentication token.") from exc


def generate_password_reset_token(user: User) -> str:
    """Create a short-lived signed password reset token bound to user.token_version."""
    serializer = _get_serializer(RESET_SALT)
    return serializer.dumps({"user_id": user.id, "tv": user.token_version})


def decode_password_reset_token(token: str) -> dict:
    """Validate and decode a signed password reset token."""
    serializer = _get_serializer(RESET_SALT)
    max_age = current_app.config.get("PASSWORD_RESET_MAX_AGE_SECONDS", 1800)
    try:
        return serializer.loads(token, max_age=max_age)
    except SignatureExpired as exc:
        raise AuthenticationError("Password reset token has expired.") from exc
    except BadSignature as exc:
        raise AuthenticationError("Invalid password reset token.") from exc


def get_current_user() -> User:
    """Load the authenticated user from Authorization Bearer header and verify session state."""
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise AuthenticationError("Missing or malformed Authorization Bearer header.")

    token = auth_header.removeprefix("Bearer ").strip()
    payload = decode_auth_token(token)
    user = db.session.get(User, payload.get("user_id"))
    if user is None or not user.is_active:
        raise AuthenticationError("User account is inactive or no longer exists.")

    # Reject tokens issued before logout, deactivation, or password change
    if payload.get("tv") != user.token_version:
        raise AuthenticationError("Session has been invalidated. Please sign in again.")

    return user


def require_auth(fn: Callable) -> Callable:
    """Route decorator requiring a valid, non-revoked bearer token."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        g.current_user = get_current_user()
        return fn(*args, **kwargs)

    return wrapper


def require_roles(*allowed_roles: str) -> Callable:
    """Route decorator requiring authentication plus one of the specified roles."""

    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if user.role not in allowed_roles:
                raise AuthorizationError(
                    f"Role '{user.role}' is not permitted to access this endpoint."
                )
            g.current_user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator
