"""Role-based access control decorators."""

from __future__ import annotations

from functools import wraps
from typing import Callable

from flask import abort
from flask_login import current_user, login_required

from app.models.constants import UserRole


def role_required(*allowed_roles: str) -> Callable:
    """Restrict a route to authenticated users whose role is in allowed_roles."""

    def decorator(view_func: Callable) -> Callable:
        @wraps(view_func)
        @login_required
        def wrapped_view(*args, **kwargs):
            if current_user.role not in allowed_roles:
                abort(403)
            return view_func(*args, **kwargs)

        return wrapped_view

    return decorator


def citizen_required(view_func: Callable) -> Callable:
    return role_required(UserRole.CITIZEN)(view_func)


def worker_required(view_func: Callable) -> Callable:
    return role_required(UserRole.WORKER)(view_func)


def admin_required(view_func: Callable) -> Callable:
    return role_required(UserRole.ADMIN)(view_func)
