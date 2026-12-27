"""Worker Assignments & Repair Evidence API routes (/api/v1/assignments/)."""

from __future__ import annotations

from flask import Blueprint, Response, g, request
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from extensions import db
from app.middleware.auth import require_auth, require_roles
from app.models.assignment import WorkerAssignment
from app.models.base import UserRole
from app.schemas.worker_schema import (
    AssignComplaintRequest,
    CancelAssignmentRequest,
    ReassignComplaintRequest,
)
from app.services.complaint_service import get_complaint_by_code
from app.services.worker_service import (
    assign_complaint_to_worker,
    cancel_assignment,
    get_authorized_evidence_file,
    reassign_complaint,
    start_assigned_work,
    submit_repair_work,
)
from app.utils.exceptions import AuthorizationError, NotFoundError
from app.utils.responses import success_response

assignments_bp = Blueprint("assignments", __name__, url_prefix="/api/v1/assignments")


def _serialize_assignment_with_complaint(a: WorkerAssignment) -> dict:
    row = a.to_dict()
    c = a.complaint
    if c is not None:
        row["complaint"] = {
            "id": c.id,
            "complaint_code": c.complaint_code,
            "title": c.title,
            "description": c.description,
            "category": c.category,
            "issue_type": c.issue_type,
            "priority": c.severity,
            "status": c.status,
            "latitude": float(c.latitude),
            "longitude": float(c.longitude),
            "address": c.address,
            "ward_or_zone": c.ward_or_zone,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "resolved_at": c.resolved_at.isoformat() if c.resolved_at else None,
        }
    return row


@assignments_bp.get("")
@assignments_bp.get("/")
@require_roles(UserRole.ADMIN, UserRole.WORKER)
def list_assignments():
    stmt = (
        select(WorkerAssignment)
        .options(selectinload(WorkerAssignment.complaint))
        .order_by(WorkerAssignment.created_at.desc())
    )
    if g.current_user.role == UserRole.WORKER:
        stmt = stmt.where(WorkerAssignment.worker_id == g.current_user.id)
    assignments = db.session.execute(stmt).scalars().all()
    return success_response(
        data=[_serialize_assignment_with_complaint(a) for a in assignments],
        message="Assignments retrieved.",
        meta={"count": len(assignments)},
    )


@assignments_bp.get("/<int:assignment_id>")
@require_roles(UserRole.ADMIN, UserRole.WORKER)
def get_assignment_detail(assignment_id: int):
    """Retrieve full task detail for an assigned worker (strictly ownership-checked)."""
    assignment = db.session.get(WorkerAssignment, assignment_id)
    if assignment is None:
        raise NotFoundError(f"Assignment {assignment_id} was not found.")
    if g.current_user.role == UserRole.WORKER and assignment.worker_id != g.current_user.id:
        raise AuthorizationError("You may only access tasks assigned to you.")

    data = _serialize_assignment_with_complaint(assignment)
    c = assignment.complaint
    if c is not None:
        data["complaint_images"] = [
            {
                **img.to_dict(),
                "download_url": f"/api/v1/complaints/{c.complaint_code}/images/{img.id}/file",
            }
            for img in c.images
        ]
        data["status_history"] = [
            {
                "id": h.id,
                "previous_status": h.previous_status,
                "new_status": h.new_status,
                "remarks": h.remarks,
                "created_at": h.created_at.isoformat() if h.created_at else None,
            }
            for h in c.status_history
        ]
        data["repair_evidence"] = [
            {
                **ev.to_dict(),
                "download_url": f"/api/v1/assignments/{ev.assignment_id}/evidence/{ev.id}/file",
            }
            for ev in c.repair_evidence
        ]
    return success_response(data=data, message="Assignment detail retrieved.")


@assignments_bp.post("")
@assignments_bp.post("/")
@require_roles(UserRole.ADMIN)
def create_assignment():
    payload = AssignComplaintRequest.model_validate(request.get_json(silent=True) or {})
    assignment = assign_complaint_to_worker(g.current_user, payload)
    return success_response(
        data=assignment.to_dict(),
        message="Complaint assigned to maintenance worker.",
        status_code=201,
    )


@assignments_bp.post("/<int:assignment_id>/reassign")
@require_roles(UserRole.ADMIN)
def reassign(assignment_id: int):
    payload = ReassignComplaintRequest.model_validate(request.get_json(silent=True) or {})
    replacement = reassign_complaint(g.current_user, assignment_id, payload)
    return success_response(
        data=replacement.to_dict(),
        message="Complaint reassigned to new maintenance worker.",
    )


@assignments_bp.post("/<int:assignment_id>/cancel")
@require_roles(UserRole.ADMIN)
def cancel_active_assignment(assignment_id: int):
    """Admin cancels/unassigns an active assignment back to Approved status."""
    payload = CancelAssignmentRequest.model_validate(request.get_json(silent=True) or {})
    cancelled = cancel_assignment(g.current_user, assignment_id, payload)
    return success_response(
        data=cancelled.to_dict(),
        message="Worker assignment cancelled and complaint returned to Approved queue.",
    )


@assignments_bp.get("/history/<string:complaint_code>")
@require_roles(UserRole.ADMIN)
def assignment_history(complaint_code: str):
    complaint = get_complaint_by_code(complaint_code)
    records = (
        db.session.execute(
            select(WorkerAssignment)
            .where(WorkerAssignment.complaint_id == complaint.id)
            .order_by(WorkerAssignment.created_at.asc())
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[r.to_dict() for r in records],
        message="Assignment history retrieved.",
        meta={"count": len(records)},
    )


@assignments_bp.post("/<int:assignment_id>/start")
@require_roles(UserRole.WORKER)
def worker_start_work(assignment_id: int):
    assignment = start_assigned_work(g.current_user, assignment_id)
    return success_response(
        data=assignment.to_dict(),
        message="Maintenance work marked In Progress.",
    )


@assignments_bp.post("/<int:assignment_id>/submit-work")
@require_roles(UserRole.WORKER)
def worker_submit_work(assignment_id: int):
    """Worker submits repair completion notes and evidence images for admin verification."""
    description = request.form.get("completion_description", "")
    files = request.files.getlist("evidence") or (
        [request.files["image"]] if "image" in request.files else []
    )
    assignment, evidence = submit_repair_work(
        worker=g.current_user,
        assignment_id=assignment_id,
        completion_description=description,
        evidence_files=files,
    )
    return success_response(
        data={
            "assignment": assignment.to_dict(),
            "evidence": [ev.to_dict() for ev in evidence],
        },
        message="Repair work submitted for administrator verification.",
    )


@assignments_bp.get("/<int:assignment_id>/evidence/<int:evidence_id>/file")
@require_auth
def download_evidence_file(assignment_id: int, evidence_id: int):
    """Authorized private download for repair evidence photographs."""
    ev, raw_bytes = get_authorized_evidence_file(g.current_user, assignment_id, evidence_id)
    return Response(raw_bytes, mimetype=ev.mime_type)
