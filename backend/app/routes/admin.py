"""Administration API routes (/api/v1/admin/) — overview analytics, duplicate alerts, system info."""

from __future__ import annotations

from datetime import datetime, timezone

from flask import Blueprint, current_app, request
from sqlalchemy import func, select

from extensions import db
from app.middleware.auth import require_roles
from app.models.assignment import WorkerAssignment
from app.models.base import (
    AssignmentStatus,
    AvailabilityStatus,
    ComplaintCategory,
    ComplaintStatus,
    UserRole,
)
from app.models.complaint import Complaint, DuplicateDetectionAttempt
from app.models.user import User, WorkerAvailability
from app.utils.responses import success_response

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")


def _parse_iso_date(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.strip())
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


@admin_bp.get("/overview")
@require_roles(UserRole.ADMIN)
def admin_overview():
    """Return live database-driven KPI counts and Recharts datasets with optional date filters."""
    start_dt = _parse_iso_date(request.args.get("start_date"))
    end_dt = _parse_iso_date(request.args.get("end_date"))

    complaint_stmt = select(Complaint)
    if start_dt:
        complaint_stmt = complaint_stmt.where(Complaint.created_at >= start_dt)
    if end_dt:
        complaint_stmt = complaint_stmt.where(Complaint.created_at <= end_dt)

    complaints = list(db.session.execute(complaint_stmt).scalars().all())

    status_counts: dict[str, int] = {st: 0 for st in ComplaintStatus.ALL}
    category_counts: dict[str, int] = {cat: 0 for cat in ComplaintCategory.ALL}
    zone_counts: dict[str, int] = {}
    monthly_map: dict[str, dict[str, int]] = {}

    for c in complaints:
        status_counts[c.status] = status_counts.get(c.status, 0) + 1
        category_counts[c.category] = category_counts.get(c.category, 0) + 1
        zone_key = (c.ward_or_zone or "Unassigned Zone").strip()
        zone_counts[zone_key] = zone_counts.get(zone_key, 0) + 1
        if c.created_at:
            month_key = c.created_at.strftime("%Y-%m")
            bucket = monthly_map.setdefault(month_key, {"total": 0, "resolved": 0})
            bucket["total"] += 1
            if c.status == ComplaintStatus.RESOLVED:
                bucket["resolved"] += 1

    workers = list(
        db.session.execute(select(User).where(User.role == UserRole.WORKER)).scalars().all()
    )
    available_workers = sum(
        1
        for w in workers
        if w.is_active
        and w.availability
        and w.availability.availability_status == AvailabilityStatus.AVAILABLE
    )

    completed_rows = db.session.execute(
        select(WorkerAssignment.worker_id, func.count(WorkerAssignment.id))
        .where(WorkerAssignment.assignment_status == AssignmentStatus.COMPLETED)
        .group_by(WorkerAssignment.worker_id)
    ).all()
    completed_by_worker = {wid: cnt for wid, cnt in completed_rows}

    worker_workload = [
        {
            "worker_id": w.id,
            "worker_name": w.full_name,
            "active": w.availability.current_active_assignments if w.availability else 0,
            "completed": completed_by_worker.get(w.id, 0),
            "max_capacity": w.availability.max_active_assignments if w.availability else 5,
        }
        for w in workers
        if w.is_active
    ]

    monthly_trends = [
        {"month": m, "total": vals["total"], "resolved": vals["resolved"]}
        for m, vals in sorted(monthly_map.items())
    ]

    return success_response(
        data={
            "counts": {
                "total_complaints": len(complaints),
                "pending": status_counts.get(ComplaintStatus.PENDING, 0),
                "approved": status_counts.get(ComplaintStatus.APPROVED, 0),
                "assigned": status_counts.get(ComplaintStatus.ASSIGNED, 0),
                "in_progress": status_counts.get(ComplaintStatus.IN_PROGRESS, 0),
                "work_submitted": status_counts.get(ComplaintStatus.WORK_SUBMITTED, 0),
                "returned_for_correction": status_counts.get(
                    ComplaintStatus.RETURNED_FOR_CORRECTION, 0
                ),
                "resolved": status_counts.get(ComplaintStatus.RESOLVED, 0),
                "rejected": status_counts.get(ComplaintStatus.REJECTED, 0),
                "total_workers": len(workers),
                "available_workers": available_workers,
            },
            "charts": {
                "by_category": [
                    {"category": cat, "count": count} for cat, count in category_counts.items()
                ],
                "by_status": [
                    {"status": st, "count": count}
                    for st, count in status_counts.items()
                    if count > 0
                ],
                "monthly_trends": monthly_trends,
                "worker_workload": worker_workload,
                "road_vs_drainage": [
                    {"name": "Road Repair", "count": category_counts.get(ComplaintCategory.ROAD_REPAIR, 0)},
                    {"name": "Drainage", "count": category_counts.get(ComplaintCategory.DRAINAGE, 0)},
                    {"name": "Other", "count": category_counts.get(ComplaintCategory.OTHER, 0)},
                ],
                "by_zone": [
                    {"zone": z, "count": cnt}
                    for z, cnt in sorted(zone_counts.items(), key=lambda x: x[1], reverse=True)
                ],
            },
        },
        message="Admin overview retrieved.",
    )


@admin_bp.get("/duplicate-alerts")
@require_roles(UserRole.ADMIN)
def list_duplicate_alerts():
    """Return blocked and flagged duplicate detection attempts for admin inspection."""
    attempts = list(
        db.session.execute(
            select(DuplicateDetectionAttempt)
            .where(DuplicateDetectionAttempt.flagged_as_duplicate.is_(True))
            .order_by(DuplicateDetectionAttempt.created_at.desc())
            .limit(100)
        )
        .scalars()
        .all()
    )

    items = []
    for att in attempts:
        matched = (
            db.session.get(Complaint, att.matched_complaint_id)
            if att.matched_complaint_id
            else None
        )
        source = (
            db.session.get(Complaint, att.source_complaint_id)
            if att.source_complaint_id
            else None
        )
        items.append(
            {
                "id": att.id,
                "source_complaint_code": source.complaint_code if source else None,
                "matched_complaint_code": matched.complaint_code if matched else None,
                "matched_title": matched.title if matched else None,
                "matched_category": matched.category if matched else None,
                "matched_status": matched.status if matched else None,
                "text_similarity_score": att.text_similarity_score,
                "geo_distance_meters": att.geo_distance_meters,
                "combined_score": att.combined_score,
                "threshold_used": att.threshold_used,
                "resolution_decision": att.resolution_decision,
                "created_at": att.created_at.isoformat() if att.created_at else None,
            }
        )

    return success_response(
        data=items,
        message="Duplicate alerts retrieved.",
        meta={"count": len(items)},
    )


@admin_bp.get("/system-info")
@require_roles(UserRole.ADMIN)
def system_info():
    """Return safe, non-secret application configuration for Admin Settings."""
    db_uri = current_app.config.get("SQLALCHEMY_DATABASE_URI", "")
    dialect = db_uri.split(":", 1)[0] if db_uri else "unknown"
    return success_response(
        data={
            "app_name": current_app.config.get("APP_NAME", "InfraGuard API"),
            "app_version": current_app.config.get("APP_VERSION", "0.1.0"),
            "api_version": current_app.config.get("API_VERSION", "v1"),
            "environment": current_app.config.get("ENV_NAME", "development"),
            "database_dialect": dialect,
            "storage_backend": current_app.config.get("STORAGE_BACKEND", "local"),
            "max_upload_mb": current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024)
            // (1024 * 1024),
            "rate_limit_default": current_app.config.get("RATELIMIT_DEFAULT", ""),
            "duplicate_threshold": float(
                current_app.config.get("DUPLICATE_SIMILARITY_THRESHOLD", 0.70)
            ),
            "duplicate_distance_meters": float(
                current_app.config.get("DUPLICATE_DISTANCE_METERS", 100.0)
            ),
            "duplicate_window_days": int(current_app.config.get("DUPLICATE_WINDOW_DAYS", 30)),
            "ml_confidence_threshold": float(
                current_app.config.get("ML_CONFIDENCE_THRESHOLD", 0.60)
            ),
        },
        message="System configuration retrieved.",
    )
