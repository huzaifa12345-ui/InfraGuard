"""Server-enforced complaint lifecycle state machine."""

from __future__ import annotations

from datetime import datetime, timezone

from app.extensions import db
from app.models.complaint import Complaint
from app.models.constants import ComplaintStatus, UserRole
from app.models.user import User
from app.models.workflow import ComplaintStatusHistory


class InvalidTransitionError(ValueError):
    """Raised when a complaint status transition is disallowed by lifecycle rules."""


class UnauthorizedTransitionError(PermissionError):
    """Raised when the acting user's role is not permitted to perform a transition."""


# Allowed state transitions: current_status -> {next_status: allowed_roles}
ALLOWED_TRANSITIONS: dict[str, dict[str, set[str]]] = {
    ComplaintStatus.PENDING_REVIEW: {
        ComplaintStatus.APPROVED: {UserRole.ADMIN},
        ComplaintStatus.REJECTED: {UserRole.ADMIN},
        ComplaintStatus.INFORMATION_REQUIRED: {UserRole.ADMIN},
    },
    ComplaintStatus.INFORMATION_REQUIRED: {
        ComplaintStatus.PENDING_REVIEW: {UserRole.CITIZEN, UserRole.ADMIN},
        ComplaintStatus.REJECTED: {UserRole.ADMIN},
    },
    ComplaintStatus.APPROVED: {
        ComplaintStatus.ASSIGNED: {UserRole.ADMIN},
        ComplaintStatus.REJECTED: {UserRole.ADMIN},
    },
    ComplaintStatus.ASSIGNED: {
        ComplaintStatus.ACCEPTED: {UserRole.WORKER},
        ComplaintStatus.APPROVED: {UserRole.ADMIN},  # Unassign / reassign
    },
    ComplaintStatus.ACCEPTED: {
        ComplaintStatus.IN_PROGRESS: {UserRole.WORKER},
        ComplaintStatus.ASSIGNED: {UserRole.ADMIN},
    },
    ComplaintStatus.IN_PROGRESS: {
        ComplaintStatus.AWAITING_VERIFICATION: {UserRole.WORKER},
    },
    ComplaintStatus.AWAITING_VERIFICATION: {
        ComplaintStatus.RESOLVED: {UserRole.ADMIN},
        ComplaintStatus.RETURNED_FOR_CORRECTION: {UserRole.ADMIN},
    },
    ComplaintStatus.RETURNED_FOR_CORRECTION: {
        ComplaintStatus.IN_PROGRESS: {UserRole.WORKER},
        ComplaintStatus.AWAITING_VERIFICATION: {UserRole.WORKER},
    },
    ComplaintStatus.RESOLVED: {},
    ComplaintStatus.REJECTED: {},
}


def can_transition(current_status: str, new_status: str, actor_role: str) -> bool:
    """Return True if actor_role can move a complaint from current_status to new_status."""
    allowed_next = ALLOWED_TRANSITIONS.get(current_status, {})
    allowed_roles = allowed_next.get(new_status)
    return bool(allowed_roles and actor_role in allowed_roles)


def transition_complaint_status(
    complaint: Complaint,
    new_status: str,
    actor: User,
    remarks: str | None = None,
    internal_note: str | None = None,
    commit: bool = True,
) -> ComplaintStatusHistory:
    """Validate and apply a complaint status transition with immutable history logging."""
    if new_status not in ComplaintStatus.ALL:
        raise InvalidTransitionError(f"Unknown complaint status: {new_status!r}")

    current_status = complaint.status
    allowed_next = ALLOWED_TRANSITIONS.get(current_status, {})

    if new_status not in allowed_next:
        raise InvalidTransitionError(
            f"Transition from {current_status!r} to {new_status!r} is not allowed."
        )

    if actor.role not in allowed_next[new_status]:
        raise UnauthorizedTransitionError(
            f"Role {actor.role!r} cannot transition complaint from "
            f"{current_status!r} to {new_status!r}."
        )

    complaint.status = new_status
    if new_status == ComplaintStatus.RESOLVED:
        complaint.resolved_at = datetime.now(timezone.utc)

    history_entry = ComplaintStatusHistory(
        complaint_id=complaint.id,
        previous_status=current_status,
        new_status=new_status,
        changed_by_id=actor.id,
        actor_role=actor.role,
        remarks=(remarks or "").strip() or None,
        internal_note=(internal_note or "").strip() or None,
    )
    db.session.add(history_entry)

    if commit:
        db.session.commit()
    else:
        db.session.flush()

    return history_entry
