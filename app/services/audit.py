"""Audit logging and notification helper services."""

from __future__ import annotations

from flask import request

from app.extensions import db
from app.models.engagement import Notification
from app.models.system import AdministrativeAuditLog


def log_audit_event(
    actor_id: int | None,
    action: str,
    target_type: str,
    target_id: str | int | None = None,
    details: str | None = None,
    commit: bool = True,
) -> AdministrativeAuditLog:
    """Record a security or governance event in administrative_audit_logs."""
    ip_address = None
    try:
        ip_address = request.headers.get("X-Forwarded-For", request.remote_addr)
    except RuntimeError:
        ip_address = None

    entry = AdministrativeAuditLog(
        actor_id=actor_id,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        details=details,
        ip_address=ip_address,
    )
    db.session.add(entry)
    if commit:
        db.session.commit()
    else:
        db.session.flush()
    return entry


def create_notification(
    recipient_id: int,
    title: str,
    message: str,
    complaint_id: int | None = None,
    notification_type: str = "status_update",
    commit: bool = True,
) -> Notification:
    """Create a persisted notification for a user."""
    notif = Notification(
        recipient_id=recipient_id,
        complaint_id=complaint_id,
        title=title,
        message=message,
        notification_type=notification_type,
    )
    db.session.add(notif)
    if commit:
        db.session.commit()
    else:
        db.session.flush()
    return notif


def notify_complaint_followers(
    complaint,
    title: str,
    message: str,
    notification_type: str = "status_update",
    commit: bool = False,
) -> int:
    """Notify the primary citizen reporter AND every citizen linked to this complaint."""
    from app.models.complaint import LinkedComplaintReporter

    recipient_ids: set[int] = {complaint.reporter_id}
    for link in LinkedComplaintReporter.query.filter_by(complaint_id=complaint.id).all():
        recipient_ids.add(link.user_id)

    for uid in recipient_ids:
        create_notification(
            recipient_id=uid,
            title=title,
            message=message,
            complaint_id=complaint.id,
            notification_type=notification_type,
            commit=False,
        )

    if commit:
        db.session.commit()
    else:
        db.session.flush()
    return len(recipient_ids)
