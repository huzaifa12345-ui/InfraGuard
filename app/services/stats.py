"""Real database-backed statistics queries for public and role dashboards."""

from __future__ import annotations

from sqlalchemy import func

from app.extensions import db
from app.models.complaint import Complaint, DuplicateComplaintMatch
from app.models.constants import ComplaintStatus, UserRole
from app.models.user import User, WorkerProfile
from app.models.workflow import Assignment


def _confirmed_duplicate_ids() -> list[int]:
    """Return complaint IDs confirmed as duplicates so they never inflate resolved counts."""
    return [
        row[0]
        for row in db.session.query(DuplicateComplaintMatch.source_complaint_id)
        .filter(DuplicateComplaintMatch.resolution_status == "confirmed")
        .distinct()
        .all()
    ]


def get_public_overview_stats() -> dict[str, int | float]:
    """Return live aggregate statistics directly from the database (excluding confirmed duplicates from resolved counts)."""
    dup_ids = _confirmed_duplicate_ids()
    total_reports = db.session.query(func.count(Complaint.id)).scalar() or 0
    resolved_q = db.session.query(func.count(Complaint.id)).filter(
        Complaint.status == ComplaintStatus.RESOLVED
    )
    if dup_ids:
        resolved_q = resolved_q.filter(~Complaint.id.in_(dup_ids))
    resolved_reports = resolved_q.scalar() or 0
    active_reports = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status.in_(ComplaintStatus.ACTIVE_STATES))
        .scalar()
        or 0
    )
    active_maintenance_tasks = (
        db.session.query(func.count(Assignment.id))
        .filter(Assignment.is_active.is_(True))
        .scalar()
        or 0
    )
    available_workers = (
        db.session.query(func.count(WorkerProfile.id))
        .filter(WorkerProfile.is_available.is_(True))
        .scalar()
        or 0
    )
    registered_citizens = (
        db.session.query(func.count(User.id))
        .filter(User.role == UserRole.CITIZEN, User.is_active_account.is_(True))
        .scalar()
        or 0
    )
    resolution_rate = (
        round((resolved_reports / total_reports) * 100, 1) if total_reports > 0 else 0.0
    )

    return {
        "total_reports": total_reports,
        "resolved_reports": resolved_reports,
        "active_reports": active_reports,
        "active_maintenance_tasks": active_maintenance_tasks,
        "resolution_rate": resolution_rate,
        "available_workers": available_workers,
        "registered_citizens": registered_citizens,
    }


def get_citizen_dashboard_stats(user_id: int) -> dict[str, int]:
    """Return live complaint metrics for a specific citizen."""
    total = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.reporter_id == user_id)
        .scalar()
        or 0
    )
    active = (
        db.session.query(func.count(Complaint.id))
        .filter(
            Complaint.reporter_id == user_id,
            Complaint.status.in_(ComplaintStatus.ACTIVE_STATES),
        )
        .scalar()
        or 0
    )
    resolved = (
        db.session.query(func.count(Complaint.id))
        .filter(
            Complaint.reporter_id == user_id,
            Complaint.status == ComplaintStatus.RESOLVED,
        )
        .scalar()
        or 0
    )
    needs_info = (
        db.session.query(func.count(Complaint.id))
        .filter(
            Complaint.reporter_id == user_id,
            Complaint.status == ComplaintStatus.INFORMATION_REQUIRED,
        )
        .scalar()
        or 0
    )
    return {
        "total": total,
        "active": active,
        "resolved": resolved,
        "needs_info": needs_info,
    }


def get_admin_dashboard_stats() -> dict[str, int | float | None]:
    """Return comprehensive live operational metrics for the Admin Command Center."""
    total_complaints = db.session.query(func.count(Complaint.id)).scalar() or 0
    pending_review = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status == ComplaintStatus.PENDING_REVIEW)
        .scalar()
        or 0
    )
    approved = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status == ComplaintStatus.APPROVED)
        .scalar()
        or 0
    )
    assigned = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status == ComplaintStatus.ASSIGNED)
        .scalar()
        or 0
    )
    active_repairs = (
        db.session.query(func.count(Complaint.id))
        .filter(
            Complaint.status.in_(
                (
                    ComplaintStatus.ACCEPTED,
                    ComplaintStatus.IN_PROGRESS,
                    ComplaintStatus.RETURNED_FOR_CORRECTION,
                )
            )
        )
        .scalar()
        or 0
    )
    awaiting_verification = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status == ComplaintStatus.AWAITING_VERIFICATION)
        .scalar()
        or 0
    )
    dup_ids = _confirmed_duplicate_ids()
    resolved_q = db.session.query(func.count(Complaint.id)).filter(
        Complaint.status == ComplaintStatus.RESOLVED
    )
    if dup_ids:
        resolved_q = resolved_q.filter(~Complaint.id.in_(dup_ids))
    resolved = resolved_q.scalar() or 0
    rejected = (
        db.session.query(func.count(Complaint.id))
        .filter(Complaint.status == ComplaintStatus.REJECTED)
        .scalar()
        or 0
    )
    in_progress = assigned + active_repairs
    total_workers = db.session.query(func.count(WorkerProfile.id)).scalar() or 0
    available_workers = (
        db.session.query(func.count(WorkerProfile.id))
        .filter(
            WorkerProfile.is_available.is_(True),
            WorkerProfile.availability_status == "Available",
        )
        .scalar()
        or 0
    )

    # Average resolution time in hours derived strictly from actual resolved complaints
    resolved_rows = (
        Complaint.query.filter(
            Complaint.status == ComplaintStatus.RESOLVED,
            Complaint.resolved_at.isnot(None),
            Complaint.created_at.isnot(None),
        ).all()
    )
    avg_resolution_hours: float | None = None
    if resolved_rows:
        deltas = []
        for row in resolved_rows:
            c_at = row.created_at
            r_at = row.resolved_at
            if c_at.tzinfo is not None and r_at.tzinfo is None:
                c_at = c_at.replace(tzinfo=None)
            elif c_at.tzinfo is None and r_at.tzinfo is not None:
                r_at = r_at.replace(tzinfo=None)
            hours = max(0.0, (r_at - c_at).total_seconds() / 3600.0)
            deltas.append(hours)
        avg_resolution_hours = round(sum(deltas) / len(deltas), 1)

    resolution_rate = (
        round((resolved / total_complaints) * 100, 1) if total_complaints > 0 else 0.0
    )

    return {
        "total_complaints": total_complaints,
        "pending_review": pending_review,
        "approved": approved,
        "assigned": assigned,
        "active_repairs": active_repairs,
        "in_progress": in_progress,
        "awaiting_verification": awaiting_verification,
        "resolved": resolved,
        "rejected": rejected,
        "total_workers": total_workers,
        "available_workers": available_workers,
        "avg_resolution_hours": avg_resolution_hours,
        "resolution_rate": resolution_rate,
    }


def get_worker_dashboard_stats(worker_profile_id: int) -> dict[str, int]:
    """Return live field task metrics for a maintenance worker."""
    assigned_tasks = (
        db.session.query(func.count(Assignment.id))
        .join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == worker_profile_id,
            Assignment.is_active.is_(True),
            Complaint.status == ComplaintStatus.ASSIGNED,
        )
        .scalar()
        or 0
    )
    active_maintenance = (
        db.session.query(func.count(Assignment.id))
        .join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == worker_profile_id,
            Assignment.is_active.is_(True),
            Complaint.status.in_(
                (
                    ComplaintStatus.ACCEPTED,
                    ComplaintStatus.IN_PROGRESS,
                    ComplaintStatus.RETURNED_FOR_CORRECTION,
                )
            ),
        )
        .scalar()
        or 0
    )
    awaiting_verification = (
        db.session.query(func.count(Assignment.id))
        .join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == worker_profile_id,
            Assignment.is_active.is_(True),
            Complaint.status == ComplaintStatus.AWAITING_VERIFICATION,
        )
        .scalar()
        or 0
    )
    completed_assignments = (
        db.session.query(func.count(Assignment.id))
        .join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == worker_profile_id,
            db.or_(
                Assignment.completed_at.isnot(None),
                Complaint.status == ComplaintStatus.RESOLVED,
            ),
        )
        .scalar()
        or 0
    )
    active_assignments = assigned_tasks + active_maintenance + awaiting_verification
    return {
        "assigned_tasks": assigned_tasks,
        "active_maintenance": active_maintenance,
        "awaiting_verification": awaiting_verification,
        "completed_tasks": completed_assignments,
        "active_assignments": active_assignments,
        "completed_assignments": completed_assignments,
    }
