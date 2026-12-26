"""Database-backed notification service for InfraGuard lifecycle events."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select

from extensions import db
from app.models.base import UserRole, utc_now
from app.models.system import Notification
from app.models.user import User
from app.utils.exceptions import AuthorizationError, NotFoundError


def create_notification(
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
    complaint_id: int | None = None,
) -> Notification:
    """Stage a notification record while avoiding duplicates for rapid repeated requests."""
    cutoff = utc_now() - timedelta(minutes=5)
    existing = db.session.execute(
        select(Notification).where(
            Notification.user_id == user_id,
            Notification.complaint_id == complaint_id,
            Notification.notification_type == notification_type,
            Notification.title == title,
            Notification.is_read.is_(False),
            Notification.created_at >= cutoff,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    note = Notification(
        user_id=user_id,
        complaint_id=complaint_id,
        title=title,
        message=message,
        notification_type=notification_type,
    )
    db.session.add(note)
    return note


def notify_active_admins(
    title: str,
    message: str,
    notification_type: str,
    complaint_id: int | None = None,
) -> None:
    """Create database notifications for all active administrators."""
    admin_ids = list(
        db.session.execute(
            select(User.id).where(User.role == UserRole.ADMIN, User.is_active.is_(True))
        )
        .scalars()
        .all()
    )
    for admin_id in admin_ids:
        create_notification(
            user_id=admin_id,
            title=title,
            message=message,
            notification_type=notification_type,
            complaint_id=complaint_id,
        )


def list_user_notifications(user_id: int, unread_only: bool = False, limit: int = 50) -> list[Notification]:
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    stmt = stmt.order_by(Notification.created_at.desc()).limit(limit)
    return list(db.session.execute(stmt).scalars().all())


def get_user_notification(user_id: int, notification_id: int) -> Notification:
    note = db.session.get(Notification, notification_id)
    if note is None:
        raise NotFoundError(f"Notification {notification_id} was not found.")
    if note.user_id != user_id:
        raise AuthorizationError("You may only access your own notifications.")
    return note


def mark_notification_read(user_id: int, notification_id: int) -> Notification:
    note = get_user_notification(user_id, notification_id)
    if not note.is_read:
        note.is_read = True
        note.read_at = utc_now()
        db.session.commit()
    return note


def mark_all_notifications_read(user_id: int) -> int:
    unread = list(
        db.session.execute(
            select(Notification).where(
                Notification.user_id == user_id,
                Notification.is_read.is_(False),
            )
        )
        .scalars()
        .all()
    )
    now = utc_now()
    for note in unread:
        note.is_read = True
        note.read_at = now
    db.session.commit()
    return len(unread)
