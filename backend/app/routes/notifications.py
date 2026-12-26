"""Notifications API routes (/api/v1/notifications/)."""

from __future__ import annotations

from flask import Blueprint, g, request

from app.middleware.auth import require_auth
from app.services.notification_service import (
    get_user_notification,
    list_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.utils.responses import success_response

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/v1/notifications")


@notifications_bp.get("")
@notifications_bp.get("/")
@require_auth
def list_notifications():
    unread_only = request.args.get("unread_only", "false").lower() in {"1", "true", "yes"}
    limit = min(max(request.args.get("limit", default=50, type=int), 1), 100)
    notifications = list_user_notifications(
        user_id=g.current_user.id,
        unread_only=unread_only,
        limit=limit,
    )
    return success_response(
        data=[n.to_dict() for n in notifications],
        message="Notifications retrieved.",
        meta={"count": len(notifications)},
    )


@notifications_bp.get("/<int:notification_id>")
@require_auth
def get_notification(notification_id: int):
    note = get_user_notification(g.current_user.id, notification_id)
    return success_response(data=note.to_dict(), message="Notification retrieved.")


@notifications_bp.patch("/<int:notification_id>/read")
@require_auth
def read_notification(notification_id: int):
    note = mark_notification_read(g.current_user.id, notification_id)
    return success_response(data=note.to_dict(), message="Notification marked as read.")


@notifications_bp.post("/read-all")
@require_auth
def read_all_notifications():
    updated_count = mark_all_notifications_read(g.current_user.id)
    return success_response(
        data={"marked_read": updated_count},
        message=f"Marked {updated_count} notifications as read.",
    )
