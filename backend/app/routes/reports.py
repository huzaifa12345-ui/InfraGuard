"""Reporting and export API routes (/api/v1/reports/) with RBAC enforcement."""

from __future__ import annotations

from datetime import datetime, timezone

from flask import Blueprint, Response, g, request
from sqlalchemy import desc, func, select

from extensions import db
from app.middleware.auth import require_auth, require_roles
from app.models.base import UserRole
from app.models.complaint import Complaint
from app.services.complaint_service import assert_can_view_complaint, get_complaint_by_code
from app.services.report_service import (
    build_category_report_pdf,
    build_complaint_list_pdf,
    build_complaints_csv,
    build_individual_complaint_pdf,
    build_monthly_report_pdf,
    build_worker_task_report_pdf,
)
from app.services.worker_service import get_worker_or_404
from app.utils.exceptions import AuthorizationError, ValidationAppError
from app.utils.pdf_generator import generate_summary_pdf
from app.utils.responses import success_response

reports_bp = Blueprint("reports", __name__, url_prefix="/api/v1/reports")


@reports_bp.get("/status")
def reporting_status():
    total = db.session.execute(select(func.count(Complaint.id))).scalar_one()
    return success_response(
        data={
            "pdf_engine": "reportlab",
            "available_reports": [
                "individual-complaint-pdf",
                "complaint-list-pdf",
                "worker-task-pdf",
                "monthly-pdf",
                "category-pdf",
                "complaints-csv",
            ],
            "complaints_indexed": total,
        },
        message="Reporting service ready.",
    )


@reports_bp.get("/summary.pdf")
@require_roles(UserRole.ADMIN)
def download_summary_pdf():
    total = db.session.execute(select(func.count(Complaint.id))).scalar_one()
    pdf_bytes = generate_summary_pdf(
        title="InfraGuard System Summary Report",
        lines=[
            f"Total Registered Complaints: {total}",
            "Database Engine: SQLAlchemy Centralized Schema",
        ],
    )
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": 'inline; filename="infraguard-summary.pdf"'},
    )


@reports_bp.get("/complaints/<string:complaint_code>.pdf")
@require_auth
def individual_complaint_pdf(complaint_code: str):
    """Download individual complaint PDF (Citizen owner, assigned Worker, or Admin)."""
    complaint = get_complaint_by_code(complaint_code)
    assert_can_view_complaint(g.current_user, complaint)
    pdf_bytes = build_individual_complaint_pdf(complaint)
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{complaint.complaint_code}.pdf"'
        },
    )


@reports_bp.get("/complaints.pdf")
@require_roles(UserRole.ADMIN)
def complaint_list_pdf():
    """Admin-only filtered complaint list PDF export (supports category, status, zone)."""
    stmt = select(Complaint)
    category = request.args.get("category")
    status = request.args.get("status")
    zone = request.args.get("zone")
    if category:
        stmt = stmt.where(Complaint.category == category)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if zone:
        stmt = stmt.where(Complaint.ward_or_zone.ilike(f"%{zone.strip()}%"))

    complaints = list(
        db.session.execute(stmt.order_by(desc(Complaint.created_at)).limit(200)).scalars().all()
    )
    pdf_bytes = build_complaint_list_pdf(complaints)
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="infraguard-complaints.pdf"'},
    )


@reports_bp.get("/workers/<int:worker_id>.pdf")
@require_roles(UserRole.ADMIN, UserRole.WORKER)
def worker_task_report_pdf(worker_id: int):
    """Download worker task report PDF (Admin or that specific Worker)."""
    if g.current_user.role == UserRole.WORKER and g.current_user.id != worker_id:
        raise AuthorizationError("Workers may only download their own task report.")
    worker = get_worker_or_404(worker_id)
    pdf_bytes = build_worker_task_report_pdf(worker)
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="worker-{worker.id}-tasks.pdf"'},
    )


@reports_bp.get("/monthly.pdf")
@require_roles(UserRole.ADMIN)
def monthly_report_pdf():
    now = datetime.now(timezone.utc)
    year = request.args.get("year", default=now.year, type=int)
    month = request.args.get("month", default=now.month, type=int)
    if month < 1 or month > 12 or year < 2000 or year > 2100:
        raise ValidationAppError("Invalid year or month parameter.")
    pdf_bytes = build_monthly_report_pdf(year, month)
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="infraguard-monthly-{year:04d}-{month:02d}.pdf"'
        },
    )


@reports_bp.get("/categories.pdf")
@require_roles(UserRole.ADMIN)
def category_report_pdf():
    pdf_bytes = build_category_report_pdf()
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="infraguard-categories.pdf"'},
    )


@reports_bp.get("/complaints.csv")
@require_roles(UserRole.ADMIN)
def complaints_csv_export():
    """Admin-only filtered CSV export of complaints."""
    stmt = select(Complaint)
    category = request.args.get("category")
    status = request.args.get("status")
    zone = request.args.get("zone")
    if category:
        stmt = stmt.where(Complaint.category == category)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if zone:
        stmt = stmt.where(Complaint.ward_or_zone.ilike(f"%{zone.strip()}%"))

    complaints = list(
        db.session.execute(stmt.order_by(desc(Complaint.created_at)).limit(1000)).scalars().all()
    )
    csv_text = build_complaints_csv(complaints)
    return Response(
        csv_text,
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="infraguard-complaints.csv"'},
    )
