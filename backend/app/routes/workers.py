"""Workers management & availability API routes (/api/v1/workers/)."""

from __future__ import annotations

from flask import Blueprint, g, request
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from extensions import db
from app.middleware.auth import require_roles
from app.models.assignment import WorkerAssignment
from app.models.base import AssignmentStatus, UserRole
from app.models.user import User, WorkerAvailability
from app.schemas.worker_schema import (
    AdminResetWorkerPasswordRequest,
    CreateWorkerRequest,
    UpdateWorkerAvailabilityRequest,
    UpdateWorkerRequest,
    WorkerAccountStatusRequest,
)
from app.services.worker_service import (
    create_worker_account,
    get_recommended_workers_for_category,
    get_workers_progress_overview,
    reset_worker_password,
    set_worker_active_status,
    update_worker_account,
    update_worker_availability,
)
from app.utils.exceptions import AuthorizationError, NotFoundError
from app.utils.responses import success_response

workers_bp = Blueprint("workers", __name__, url_prefix="/api/v1/workers")


@workers_bp.get("")
@workers_bp.get("/")
@require_roles(UserRole.ADMIN)
def list_workers():
    workers = (
        db.session.execute(
            select(User)
            .options(selectinload(User.availability))
            .where(User.role == UserRole.WORKER)
            .order_by(User.full_name.asc())
        )
        .scalars()
        .all()
    )
    completed_rows = db.session.execute(
        select(WorkerAssignment.worker_id, func.count(WorkerAssignment.id))
        .where(WorkerAssignment.assignment_status == AssignmentStatus.COMPLETED)
        .group_by(WorkerAssignment.worker_id)
    ).all()
    completed_map = {wid: cnt for wid, cnt in completed_rows}

    items = []
    for w in workers:
        item = w.to_dict()
        item["availability"] = w.availability.to_dict() if w.availability else None
        item["completed_assignments"] = completed_map.get(w.id, 0)
        items.append(item)
    return success_response(
        data=items,
        message="Workers retrieved.",
        meta={"count": len(items)},
    )


@workers_bp.get("/recommended")
@require_roles(UserRole.ADMIN)
def recommended_workers():
    """Return active workers ranked by specialization, availability, and workload."""
    category = request.args.get("category", "other")
    ranked = get_recommended_workers_for_category(category)
    return success_response(
        data=ranked,
        message="Recommended workers retrieved.",
        meta={"count": len(ranked), "category": category},
    )


@workers_bp.get("/progress")
@require_roles(UserRole.ADMIN)
def workers_progress():
    """Return real-time per-worker task progress, completion rates, and active tasks."""
    rows = get_workers_progress_overview()
    return success_response(
        data=rows,
        message="Worker progress overview retrieved.",
        meta={"count": len(rows)},
    )


@workers_bp.post("")
@workers_bp.post("/")
@require_roles(UserRole.ADMIN)
def create_worker():
    """Admin-only creation of a field maintenance worker account."""
    payload = CreateWorkerRequest.model_validate(request.get_json(silent=True) or {})
    worker = create_worker_account(g.current_user, payload)
    data = worker.to_dict()
    data["availability"] = worker.availability.to_dict() if worker.availability else None
    return success_response(
        data=data,
        message="Worker account created successfully.",
        status_code=201,
    )


@workers_bp.patch("/<int:worker_id>")
@require_roles(UserRole.ADMIN)
def update_worker(worker_id: int):
    payload = UpdateWorkerRequest.model_validate(request.get_json(silent=True) or {})
    worker = update_worker_account(g.current_user, worker_id, payload)
    data = worker.to_dict()
    data["availability"] = worker.availability.to_dict() if worker.availability else None
    return success_response(data=data, message="Worker account updated.")


@workers_bp.patch("/<int:worker_id>/status")
@require_roles(UserRole.ADMIN)
def toggle_worker_status(worker_id: int):
    """Activate or deactivate a worker account (revokes active sessions on deactivation)."""
    payload = WorkerAccountStatusRequest.model_validate(request.get_json(silent=True) or {})
    worker = set_worker_active_status(g.current_user, worker_id, payload.is_active)
    return success_response(
        data=worker.to_dict(),
        message="Worker account status updated.",
    )


@workers_bp.post("/<int:worker_id>/reset-password")
@require_roles(UserRole.ADMIN)
def admin_reset_worker_password(worker_id: int):
    """Securely reset a worker's password and invalidate prior sessions."""
    payload = AdminResetWorkerPasswordRequest.model_validate(request.get_json(silent=True) or {})
    worker = reset_worker_password(g.current_user, worker_id, payload.new_password)
    return success_response(
        data={"worker_id": worker.id, "password_reset": True},
        message="Worker credentials reset and prior sessions revoked.",
    )


@workers_bp.get("/<int:worker_id>/availability")
@require_roles(UserRole.ADMIN, UserRole.WORKER)
def get_worker_availability(worker_id: int):
    if g.current_user.role == UserRole.WORKER and g.current_user.id != worker_id:
        raise AuthorizationError("Workers may only view their own availability.")
    availability = db.session.execute(
        select(WorkerAvailability).where(WorkerAvailability.worker_id == worker_id)
    ).scalar_one_or_none()
    if availability is None:
        raise NotFoundError(f"Availability record for worker {worker_id} was not found.")
    return success_response(data=availability.to_dict(), message="Worker availability retrieved.")


@workers_bp.patch("/<int:worker_id>/availability")
@require_roles(UserRole.ADMIN, UserRole.WORKER)
def patch_worker_availability(worker_id: int):
    payload = UpdateWorkerAvailabilityRequest.model_validate(request.get_json(silent=True) or {})
    avail = update_worker_availability(g.current_user, worker_id, payload)
    return success_response(data=avail.to_dict(), message="Worker availability updated.")
