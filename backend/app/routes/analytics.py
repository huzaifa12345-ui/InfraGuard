"""Analytics API routes (/api/v1/analytics/)."""

from __future__ import annotations

from flask import Blueprint
from sqlalchemy import func, select

from extensions import db
from app.models.base import ComplaintStatus, UserRole
from app.models.complaint import Complaint
from app.models.user import User
from app.utils.responses import success_response

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/v1/analytics")


@analytics_bp.get("/public-stats")
def public_impact_stats():
    """Return live public-safe infrastructure impact counts from the database."""
    total_reports = db.session.execute(select(func.count(Complaint.id))).scalar_one()
    resolved_issues = db.session.execute(
        select(func.count(Complaint.id)).where(Complaint.status == ComplaintStatus.RESOLVED)
    ).scalar_one()
    ongoing_work = db.session.execute(
        select(func.count(Complaint.id)).where(
            Complaint.status.in_(
                [
                    ComplaintStatus.APPROVED,
                    ComplaintStatus.ASSIGNED,
                    ComplaintStatus.IN_PROGRESS,
                    ComplaintStatus.WORK_SUBMITTED,
                    ComplaintStatus.RETURNED_FOR_CORRECTION,
                ]
            )
        )
    ).scalar_one()
    registered_workers = db.session.execute(
        select(func.count(User.id)).where(
            User.role == UserRole.WORKER,
            User.is_active.is_(True),
        )
    ).scalar_one()

    return success_response(
        data={
            "total_reports": total_reports,
            "resolved_issues": resolved_issues,
            "ongoing_work": ongoing_work,
            "registered_workers": registered_workers,
        },
        message="Public infrastructure statistics retrieved.",
    )


@analytics_bp.get("/summary")
def analytics_summary():
    """Return live aggregate counts grouped by complaint status and category."""
    status_rows = db.session.execute(
        select(Complaint.status, func.count(Complaint.id)).group_by(Complaint.status)
    ).all()
    category_rows = db.session.execute(
        select(Complaint.category, func.count(Complaint.id)).group_by(Complaint.category)
    ).all()
    total = db.session.execute(select(func.count(Complaint.id))).scalar_one()

    return success_response(
        data={
            "total_complaints": total,
            "by_status": {status: count for status, count in status_rows},
            "by_category": {category: count for category, count in category_rows},
        },
        message="Analytics summary retrieved.",
    )
