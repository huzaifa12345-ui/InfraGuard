"""Users API routes (/api/v1/users/)."""

from __future__ import annotations

from flask import Blueprint
from sqlalchemy import select

from extensions import db
from app.middleware.auth import require_roles
from app.models.base import UserRole
from app.models.user import User
from app.utils.exceptions import NotFoundError
from app.utils.responses import success_response

users_bp = Blueprint("users", __name__, url_prefix="/api/v1/users")


@users_bp.get("")
@users_bp.get("/")
@require_roles(UserRole.ADMIN)
def list_users():
    users = db.session.execute(select(User).order_by(User.created_at.desc())).scalars().all()
    return success_response(
        data=[u.to_dict() for u in users],
        message="Users retrieved.",
        meta={"count": len(users)},
    )


@users_bp.get("/<int:user_id>")
@require_roles(UserRole.ADMIN)
def get_user(user_id: int):
    user = db.session.get(User, user_id)
    if user is None:
        raise NotFoundError(f"User {user_id} was not found.")
    return success_response(data=user.to_dict(), message="User retrieved.")
