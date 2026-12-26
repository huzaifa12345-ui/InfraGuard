"""Authentication API routes (/api/v1/auth/)."""

from __future__ import annotations

from flask import Blueprint, g, request

from extensions import limiter
from app.middleware.auth import require_auth
from app.schemas.auth_schema import (
    ChangePasswordRequest,
    LoginRequest,
    PasswordResetConfirmSchema,
    PasswordResetRequestSchema,
    RegisterRequest,
    UpdateProfileRequest,
)
from app.services.auth_service import (
    authenticate_user,
    change_user_password,
    confirm_password_reset,
    logout_user,
    register_citizen,
    request_password_reset,
    update_user_profile,
)
from app.utils.responses import success_response

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


@auth_bp.post("/register")
@limiter.limit("10 per hour")
def register():
    """Public citizen registration endpoint."""
    payload = RegisterRequest.model_validate(request.get_json(silent=True) or {})
    user, token = register_citizen(payload)
    return success_response(
        data={"user": user.to_dict(), "access_token": token, "token_type": "Bearer"},
        message="Citizen account registered successfully.",
        status_code=201,
    )


@auth_bp.post("/login")
@limiter.limit("10 per minute; 30 per hour")
def login():
    """Rate-limited login endpoint for Citizens, Workers, and Admins."""
    payload = LoginRequest.model_validate(request.get_json(silent=True) or {})
    user, token = authenticate_user(payload)
    return success_response(
        data={"user": user.to_dict(), "access_token": token, "token_type": "Bearer"},
        message="Authenticated successfully.",
    )


@auth_bp.get("/me")
@require_auth
def me():
    return success_response(
        data={"user": g.current_user.to_dict()},
        message="Current user profile retrieved.",
    )


@auth_bp.patch("/me")
@require_auth
def update_me():
    payload = UpdateProfileRequest.model_validate(request.get_json(silent=True) or {})
    updated = update_user_profile(g.current_user, payload)
    return success_response(
        data={"user": updated.to_dict()},
        message="Profile updated successfully.",
    )


@auth_bp.post("/change-password")
@require_auth
def change_password():
    payload = ChangePasswordRequest.model_validate(request.get_json(silent=True) or {})
    new_token = change_user_password(g.current_user, payload)
    return success_response(
        data={"access_token": new_token, "token_type": "Bearer"},
        message="Password updated and previous sessions invalidated.",
    )


@auth_bp.post("/logout")
@require_auth
def logout():
    logout_user(g.current_user)
    return success_response(
        data={"logged_out": True},
        message="Logged out successfully and active session revoked.",
    )


@auth_bp.post("/password-reset/request")
@limiter.limit("5 per hour")
def password_reset_request():
    payload = PasswordResetRequestSchema.model_validate(request.get_json(silent=True) or {})
    data = request_password_reset(payload)
    return success_response(
        data=data,
        message="If an active account matches that email, password reset instructions have been issued.",
    )


@auth_bp.post("/password-reset/confirm")
@limiter.limit("10 per hour")
def password_reset_confirm():
    payload = PasswordResetConfirmSchema.model_validate(request.get_json(silent=True) or {})
    confirm_password_reset(payload)
    return success_response(
        data={"password_reset": True},
        message="Password reset successfully. Please sign in with your new password.",
    )
