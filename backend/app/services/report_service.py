"""ReportLab PDF and CSV export generation services for InfraGuard."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from io import StringIO

from sqlalchemy import func, select

from extensions import db
from app.models.assignment import WorkerAssignment
from app.models.complaint import Complaint
from app.models.user import User
from app.utils.pdf_generator import generate_summary_pdf


def build_individual_complaint_pdf(complaint: Complaint) -> bytes:
    """Generate a detailed ReportLab PDF for one complaint and its status history."""
    lines = [
        f"Complaint Code: {complaint.complaint_code}",
        f"Title: {complaint.title}",
        f"Category: {complaint.category} | Issue Type: {complaint.issue_type}",
        f"Priority: {complaint.severity} | Status: {complaint.status}",
        f"Coordinates: {float(complaint.latitude):.6f}, {float(complaint.longitude):.6f}",
        f"Address: {complaint.address or 'Not specified'} | Zone: {complaint.ward_or_zone or 'N/A'}",
        f"Submitted At: {complaint.created_at.isoformat() if complaint.created_at else 'N/A'}",
        "",
        "Description:",
        complaint.description[:400],
        "",
        "Status History:",
    ]
    for entry in complaint.status_history:
        ts = entry.created_at.strftime("%Y-%m-%d %H:%M UTC") if entry.created_at else ""
        lines.append(
            f"  - [{ts}] {entry.previous_status or 'NEW'} -> {entry.new_status}: {entry.remarks or ''}"
        )

    lines.append("")
    lines.append("Assignment Information:")
    if complaint.assignments:
        for asg in complaint.assignments:
            w_name = asg.worker.full_name if asg.worker else f"Worker #{asg.worker_id}"
            lines.append(
                f"  - Assignment #{asg.id}: {w_name} | Status: {asg.assignment_status} | Active: {asg.is_active}"
            )
    else:
        lines.append("  - Not yet assigned.")

    lines.append("")
    lines.append("Verification Information:")
    if complaint.repair_evidence:
        for ev in complaint.repair_evidence:
            lines.append(
                f"  - Evidence #{ev.id}: {ev.verification_status.upper()} | Notes: {ev.verification_notes or ev.notes or '—'}"
            )
    else:
        lines.append("  - No repair evidence submitted yet.")

    return generate_summary_pdf(f"InfraGuard Complaint Report — {complaint.complaint_code}", lines)


def build_complaint_list_pdf(complaints: list[Complaint]) -> bytes:
    lines = [
        f"Total Complaints Included: {len(complaints)}",
        "",
    ]
    for c in complaints:
        lines.append(
            f"{c.complaint_code} | {c.category}/{c.issue_type} | {c.severity.upper()} | {c.status} | {c.title[:50]}"
        )
    return generate_summary_pdf("InfraGuard Complaints List Report", lines)


def build_worker_task_report_pdf(worker: User) -> bytes:
    assignments = list(
        db.session.execute(
            select(WorkerAssignment)
            .where(WorkerAssignment.worker_id == worker.id)
            .order_by(WorkerAssignment.created_at.desc())
        )
        .scalars()
        .all()
    )
    lines = [
        f"Worker Name: {worker.full_name} (ID: {worker.id})",
        f"Department: {worker.department or 'N/A'} | Active: {'Yes' if worker.is_active else 'No'}",
        f"Total Assignments: {len(assignments)}",
        "",
        "Assignments:",
    ]
    for a in assignments:
        code = a.complaint.complaint_code if a.complaint else str(a.complaint_id)
        lines.append(
            f"  - Assignment #{a.id} | Complaint {code} | Status: {a.assignment_status} | Active: {a.is_active}"
        )
    return generate_summary_pdf(f"InfraGuard Worker Task Report — {worker.full_name}", lines)


def build_monthly_report_pdf(year: int, month: int) -> bytes:
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = (
        datetime(year + 1, 1, 1, tzinfo=timezone.utc)
        if month == 12
        else datetime(year, month + 1, 1, tzinfo=timezone.utc)
    )
    records = list(
        db.session.execute(
            select(Complaint).where(Complaint.created_at >= start, Complaint.created_at < end)
        )
        .scalars()
        .all()
    )
    by_status: dict[str, int] = {}
    for rec in records:
        by_status[rec.status] = by_status.get(rec.status, 0) + 1

    lines = [
        f"Reporting Period: {year:04d}-{month:02d}",
        f"Total Complaints Submitted: {len(records)}",
        "",
        "Status Breakdown:",
    ]
    for st, count in sorted(by_status.items()):
        lines.append(f"  - {st}: {count}")
    if not by_status:
        lines.append("  - No complaints recorded during this period.")
    return generate_summary_pdf(f"InfraGuard Monthly Report ({year:04d}-{month:02d})", lines)


def build_category_report_pdf() -> bytes:
    rows = db.session.execute(
        select(Complaint.category, func.count(Complaint.id)).group_by(Complaint.category)
    ).all()
    lines = ["Complaint Totals by Category:", ""]
    for category, count in rows:
        lines.append(f"  - {category}: {count}")
    if not rows:
        lines.append("  - No complaints recorded yet.")
    return generate_summary_pdf("InfraGuard Category Breakdown Report", lines)


def _safe_csv_cell(value: object) -> object:
    """Neutralize spreadsheet formula injection (=, +, -, @) in exported CSV strings."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def build_complaints_csv(complaints: list[Complaint]) -> str:
    """Export complaint records to a clean RFC 4180 CSV string with formula injection protection."""
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "complaint_code",
            "title",
            "category",
            "issue_type",
            "priority",
            "status",
            "latitude",
            "longitude",
            "address",
            "ward_or_zone",
            "created_at",
            "resolved_at",
        ]
    )
    for c in complaints:
        writer.writerow(
            [
                _safe_csv_cell(c.complaint_code),
                _safe_csv_cell(c.title),
                _safe_csv_cell(c.category),
                _safe_csv_cell(c.issue_type),
                _safe_csv_cell(c.severity),
                _safe_csv_cell(c.status),
                float(c.latitude),
                float(c.longitude),
                _safe_csv_cell(c.address or ""),
                _safe_csv_cell(c.ward_or_zone or ""),
                c.created_at.isoformat() if c.created_at else "",
                c.resolved_at.isoformat() if c.resolved_at else "",
            ]
        )
    return output.getvalue()
