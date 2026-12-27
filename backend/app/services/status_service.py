"""Central complaint status transition service enforcing lifecycle & RBAC rules.

Lifecycle states:
  1. pending -> approved (admin) | rejected (admin)
  2. approved -> assigned (admin) | rejected (admin)
  3. assigned -> in_progress (worker) | assigned (admin reassignment)
  4. in_progress -> work_submitted (worker)
  5. work_submitted -> resolved (admin ONLY) | returned_for_correction (admin ONLY)
  6. returned_for_correction -> in_progress (worker) | work_submitted (worker) | assigned (admin)
"""

from __future__ import annotations

from extensions import db
from app.models.base import ComplaintStatus, UserRole, utc_now
from app.models.complaint import Complaint, StatusHistory
from app.models.user import User
from app.services.audit_service import record_audit_event
from app.services.notification_service import create_notification, notify_active_admins
from app.utils.exceptions import AuthorizationError, ValidationAppError

ALLOWED_TRANSITIONS: dict[str, dict[str, tuple[str, ...]]] = {
    ComplaintStatus.PENDING: {
        ComplaintStatus.APPROVED: (UserRole.ADMIN,),
        ComplaintStatus.REJECTED: (UserRole.ADMIN,),
    },
    ComplaintStatus.APPROVED: {
        ComplaintStatus.ASSIGNED: (UserRole.ADMIN,),
        ComplaintStatus.REJECTED: (UserRole.ADMIN,),
    },
    ComplaintStatus.ASSIGNED: {
        ComplaintStatus.IN_PROGRESS: (UserRole.WORKER,),
        ComplaintStatus.ASSIGNED: (UserRole.ADMIN,),
        ComplaintStatus.APPROVED: (UserRole.ADMIN,),
        ComplaintStatus.REJECTED: (UserRole.ADMIN,),
    },
    ComplaintStatus.IN_PROGRESS: {
        ComplaintStatus.WORK_SUBMITTED: (UserRole.WORKER,),
        ComplaintStatus.ASSIGNED: (UserRole.ADMIN,),
        ComplaintStatus.APPROVED: (UserRole.ADMIN,),
    },
    ComplaintStatus.WORK_SUBMITTED: {
        ComplaintStatus.RESOLVED: (UserRole.ADMIN,),
        ComplaintStatus.RETURNED_FOR_CORRECTION: (UserRole.ADMIN,),
    },
    ComplaintStatus.RETURNED_FOR_CORRECTION: {
        ComplaintStatus.IN_PROGRESS: (UserRole.WORKER,),
        ComplaintStatus.WORK_SUBMITTED: (UserRole.WORKER,),
        ComplaintStatus.ASSIGNED: (UserRole.ADMIN,),
        ComplaintStatus.APPROVED: (UserRole.ADMIN,),
    },
    ComplaintStatus.RESOLVED: {},
    ComplaintStatus.REJECTED: {},
}

EVENT_METADATA: dict[str, tuple[str, str, str]] = {
    ComplaintStatus.APPROVED: (
        "complaint.approved",
        "Complaint Approved",
        "Your complaint {code} has been reviewed and approved for maintenance dispatch.",
    ),
    ComplaintStatus.REJECTED: (
        "complaint.rejected",
        "Complaint Rejected",
        "Your complaint {code} was rejected during review.",
    ),
    ComplaintStatus.ASSIGNED: (
        "complaint.assigned",
        "Maintenance Worker Assigned",
        "A maintenance worker has been assigned to complaint {code}.",
    ),
    ComplaintStatus.IN_PROGRESS: (
        "complaint.work_started",
        "Repair Work Started",
        "Field maintenance work has started on complaint {code}.",
    ),
    ComplaintStatus.WORK_SUBMITTED: (
        "complaint.work_submitted",
        "Repair Evidence Submitted",
        "Repair completion evidence has been submitted for complaint {code} and awaits admin verification.",
    ),
    ComplaintStatus.RETURNED_FOR_CORRECTION: (
        "complaint.work_returned",
        "Repair Returned for Correction",
        "Submitted work for complaint {code} did not pass verification and requires correction.",
    ),
    ComplaintStatus.RESOLVED: (
        "complaint.resolved",
        "Complaint Resolved",
        "Repair work for complaint {code} has been verified and marked Resolved.",
    ),
}


def transition_complaint_status(
    complaint: Complaint,
    new_status: str,
    actor: User,
    remarks: str | None = None,
    notify_worker_id: int | None = None,
) -> StatusHistory:
    """Validate and apply a complaint status transition, logging history, audit, and notifications."""
    current_status = complaint.status
    allowed_next = ALLOWED_TRANSITIONS.get(current_status, {})

    if new_status not in allowed_next:
        raise ValidationAppError(
            f"Invalid status transition from '{current_status}' to '{new_status}'."
        )

    allowed_roles = allowed_next[new_status]
    if actor.role not in allowed_roles:
        raise AuthorizationError(
            f"Role '{actor.role}' cannot transition a complaint from '{current_status}' to '{new_status}'."
        )

    complaint.status = new_status
    if new_status == ComplaintStatus.RESOLVED:
        complaint.resolved_at = utc_now()

    history = StatusHistory(
        complaint_id=complaint.id,
        changed_by_id=actor.id,
        previous_status=current_status,
        new_status=new_status,
        remarks=remarks.strip() if remarks else None,
    )
    db.session.add(history)

    action_name, notif_title, notif_template = EVENT_METADATA.get(
        new_status,
        ("complaint.status_changed", "Complaint Status Updated", "Complaint {code} status updated."),
    )

    record_audit_event(
        action=action_name,
        entity_type="complaint",
        entity_id=complaint.complaint_code,
        actor_id=actor.id,
        metadata={
            "previous_status": current_status,
            "new_status": new_status,
            "remarks": remarks,
        },
    )

    # Notify citizen on all public-facing milestones
    if new_status in {
        ComplaintStatus.APPROVED,
        ComplaintStatus.REJECTED,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.WORK_SUBMITTED,
        ComplaintStatus.RESOLVED,
    }:
        create_notification(
            user_id=complaint.citizen_id,
            title=notif_title,
            message=notif_template.format(code=complaint.complaint_code),
            notification_type=new_status,
            complaint_id=complaint.id,
        )

    # Notify assigned worker when assigned, returned for correction, or resolved
    if notify_worker_id and new_status in {
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.RETURNED_FOR_CORRECTION,
        ComplaintStatus.RESOLVED,
    }:
        worker_msg = (
            f"You have been assigned complaint {complaint.complaint_code}."
            if new_status == ComplaintStatus.ASSIGNED
            else f"Complaint {complaint.complaint_code} was returned for correction: {remarks or 'See remarks.'}"
            if new_status == ComplaintStatus.RETURNED_FOR_CORRECTION
            else f"Your repair work for complaint {complaint.complaint_code} has been verified and resolved."
        )
        create_notification(
            user_id=notify_worker_id,
            title=notif_title,
            message=worker_msg,
            notification_type=new_status,
            complaint_id=complaint.id,
        )

    # Notify administrators when work starts or repair work is submitted for verification
    if new_status == ComplaintStatus.IN_PROGRESS:
        notify_active_admins(
            title="Field Work Started",
            message=f"Maintenance work has started on complaint {complaint.complaint_code}.",
            notification_type="work_started",
            complaint_id=complaint.id,
        )
    elif new_status == ComplaintStatus.WORK_SUBMITTED:
        notify_active_admins(
            title="Repair Work Awaiting Verification",
            message=f"Maintenance evidence has been submitted for {complaint.complaint_code} and requires admin verification.",
            notification_type="work_submitted",
            complaint_id=complaint.id,
        )

    return history
