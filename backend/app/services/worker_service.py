"""Worker management, availability, transactional assignment, and repair evidence services."""

from __future__ import annotations

from sqlalchemy import select
from werkzeug.datastructures import FileStorage

from extensions import db
from app.models.assignment import RepairEvidence, WorkerAssignment
from app.models.base import (
    AssignmentStatus,
    AvailabilityStatus,
    ComplaintStatus,
    UserRole,
    utc_now,
)
from app.models.complaint import Complaint
from app.models.user import User, WorkerAvailability
from app.schemas.worker_schema import (
    AssignComplaintRequest,
    CreateWorkerRequest,
    ReassignComplaintRequest,
    UpdateWorkerAvailabilityRequest,
    UpdateWorkerRequest,
)
from app.services.audit_service import record_audit_event
from app.services.complaint_service import get_complaint_by_code
from app.services.status_service import transition_complaint_status
from app.services.storage_service import read_private_file_bytes, validate_and_store_private_image
from app.utils.exceptions import (
    AuthorizationError,
    ConflictError,
    NotFoundError,
    ValidationAppError,
)


def create_worker_account(admin: User, payload: CreateWorkerRequest) -> User:
    """Admin-only creation of a maintenance worker account and availability profile."""
    normalized_email = payload.email.strip().lower()
    existing = db.session.execute(
        select(User).where(User.email == normalized_email)
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("An account with this email address already exists.")

    if payload.employee_code:
        dup_code = db.session.execute(
            select(User).where(User.employee_code == payload.employee_code.strip())
        ).scalar_one_or_none()
        if dup_code is not None:
            raise ConflictError("A worker with this employee code already exists.")

    worker = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        role=UserRole.WORKER,
        is_active=True,
        is_verified=True,
        department=payload.department.strip() if payload.department else None,
        employee_code=payload.employee_code.strip() if payload.employee_code else None,
    )
    worker.set_password(payload.password)
    db.session.add(worker)
    db.session.flush()

    db.session.add(
        WorkerAvailability(
            worker_id=worker.id,
            availability_status=AvailabilityStatus.AVAILABLE,
            max_active_assignments=payload.max_active_assignments,
            current_active_assignments=0,
            service_zone=payload.service_zone.strip() if payload.service_zone else None,
            specialization=payload.specialization,
        )
    )
    record_audit_event(
        action="worker.created",
        entity_type="user",
        entity_id=worker.id,
        actor_id=admin.id,
        metadata={"specialization": payload.specialization, "service_zone": payload.service_zone},
    )
    db.session.commit()
    return worker


def get_worker_or_404(worker_id: int) -> User:
    worker = db.session.execute(
        select(User).where(User.id == worker_id, User.role == UserRole.WORKER)
    ).scalar_one_or_none()
    if worker is None:
        raise NotFoundError(f"Worker {worker_id} was not found.")
    return worker


def update_worker_account(admin: User, worker_id: int, payload: UpdateWorkerRequest) -> User:
    worker = get_worker_or_404(worker_id)
    if payload.full_name is not None:
        worker.full_name = payload.full_name.strip()
    if payload.phone is not None:
        worker.phone = payload.phone.strip() or None
    if payload.department is not None:
        worker.department = payload.department.strip() or None

    avail = worker.availability
    if avail is None:
        avail = WorkerAvailability(worker_id=worker.id)
        db.session.add(avail)

    if payload.service_zone is not None:
        avail.service_zone = payload.service_zone.strip() or None
    if payload.specialization is not None:
        avail.specialization = payload.specialization
    if payload.max_active_assignments is not None:
        avail.max_active_assignments = payload.max_active_assignments

    record_audit_event(
        action="worker.updated",
        entity_type="user",
        entity_id=worker.id,
        actor_id=admin.id,
    )
    db.session.commit()
    return worker


def set_worker_active_status(admin: User, worker_id: int, is_active: bool) -> User:
    """Activate or deactivate a worker; deactivation revokes active sessions immediately."""
    worker = get_worker_or_404(worker_id)
    worker.is_active = is_active
    if not is_active:
        worker.token_version += 1
        if worker.availability:
            worker.availability.availability_status = AvailabilityStatus.OFFLINE
            worker.availability.last_status_change_at = utc_now()
    elif worker.availability and worker.availability.availability_status == AvailabilityStatus.OFFLINE:
        worker.availability.availability_status = AvailabilityStatus.AVAILABLE
        worker.availability.last_status_change_at = utc_now()

    record_audit_event(
        action="worker.activated" if is_active else "worker.deactivated",
        entity_type="user",
        entity_id=worker.id,
        actor_id=admin.id,
    )
    db.session.commit()
    return worker


def reset_worker_password(admin: User, worker_id: int, new_password: str) -> User:
    """Admin-only secure credential reset for a worker (revokes old sessions, never logs password)."""
    worker = get_worker_or_404(worker_id)
    worker.set_password(new_password)
    worker.token_version += 1
    record_audit_event(
        action="worker.password_reset_by_admin",
        entity_type="user",
        entity_id=worker.id,
        actor_id=admin.id,
    )
    db.session.commit()
    return worker


def get_recommended_workers_for_category(category: str) -> list[dict]:
    """Rank active workers by specialization match, availability, and lowest workload."""
    from sqlalchemy import func

    workers = list(
        db.session.execute(
            select(User).where(User.role == UserRole.WORKER, User.is_active.is_(True))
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

    ranked: list[dict] = []
    for w in workers:
        avail = w.availability
        status = avail.availability_status if avail else AvailabilityStatus.OFFLINE
        active_count = avail.current_active_assignments if avail else 0
        max_cap = avail.max_active_assignments if avail else 5
        spec = (avail.specialization if avail else "general") or "general"

        is_available = status == AvailabilityStatus.AVAILABLE and active_count < max_cap
        exact_spec = spec == category
        compatible = exact_spec or spec == "general" or category == "other"

        score = 0
        reasons: list[str] = []
        if exact_spec:
            score += 40
            reasons.append("Exact specialization match")
        elif compatible:
            score += 20
            reasons.append("General specialization")
        if is_available:
            score += 35
            reasons.append("Currently available")
        else:
            reasons.append(f"Status: {status}")
        load_ratio = active_count / max(max_cap, 1)
        score += int((1.0 - min(load_ratio, 1.0)) * 25)

        ranked.append(
            {
                **w.to_dict(),
                "availability": avail.to_dict() if avail else None,
                "completed_assignments": completed_map.get(w.id, 0),
                "suitability_score": score,
                "eligible": is_available and compatible,
                "recommendation_reasons": reasons,
            }
        )

    ranked.sort(key=lambda item: (item["eligible"], item["suitability_score"]), reverse=True)
    return ranked


def update_worker_availability(
    actor: User,
    worker_id: int,
    payload: UpdateWorkerAvailabilityRequest,
) -> WorkerAvailability:
    if actor.role == UserRole.WORKER and actor.id != worker_id:
        raise AuthorizationError("Workers may only update their own availability.")
    worker = get_worker_or_404(worker_id)
    avail = worker.availability
    if avail is None:
        avail = WorkerAvailability(worker_id=worker.id)
        db.session.add(avail)

    avail.availability_status = payload.availability_status
    avail.last_status_change_at = utc_now()
    if payload.service_zone is not None:
        avail.service_zone = payload.service_zone.strip() or None

    db.session.commit()
    return avail


def _validate_worker_for_complaint(worker: User, complaint: Complaint) -> WorkerAvailability:
    if not worker.is_active:
        raise ValidationAppError("Cannot assign complaint to a deactivated worker.")
    avail = worker.availability
    if avail is None:
        raise ValidationAppError("Worker availability profile is not initialized.")
    if avail.availability_status != AvailabilityStatus.AVAILABLE:
        raise ValidationAppError(
            f"Worker is currently '{avail.availability_status}' and unavailable for assignment."
        )
    if avail.current_active_assignments >= avail.max_active_assignments:
        raise ValidationAppError("Worker has reached maximum active assignment capacity.")
    if (
        avail.specialization
        and avail.specialization != "general"
        and complaint.category != "other"
        and avail.specialization != complaint.category
    ):
        raise ValidationAppError(
            f"Worker specialization '{avail.specialization}' is not compatible with category '{complaint.category}'."
        )
    return avail


def assign_complaint_to_worker(admin: User, payload: AssignComplaintRequest) -> WorkerAssignment:
    """Transactionally assign an approved complaint to an available, compatible worker."""
    complaint = get_complaint_by_code(payload.complaint_code)
    if complaint.status != ComplaintStatus.APPROVED:
        raise ValidationAppError(
            f"Complaint {complaint.complaint_code} must be 'approved' before assignment (current: '{complaint.status}')."
        )

    existing_active = db.session.execute(
        select(WorkerAssignment).where(
            WorkerAssignment.complaint_id == complaint.id,
            WorkerAssignment.is_active.is_(True),
        )
    ).scalar_one_or_none()
    if existing_active is not None:
        raise ConflictError(
            f"Complaint {complaint.complaint_code} already has an active assignment. Use reassign instead."
        )

    worker = get_worker_or_404(payload.worker_id)
    avail = _validate_worker_for_complaint(worker, complaint)

    assignment = WorkerAssignment(
        complaint_id=complaint.id,
        worker_id=worker.id,
        assigned_by_id=admin.id,
        assignment_status=AssignmentStatus.ASSIGNED,
        instructions=payload.instructions.strip() if payload.instructions else None,
        due_date=payload.due_date,
        is_active=True,
    )
    db.session.add(assignment)

    avail.current_active_assignments += 1
    if avail.current_active_assignments >= avail.max_active_assignments:
        avail.availability_status = AvailabilityStatus.BUSY
        avail.last_status_change_at = utc_now()

    transition_complaint_status(
        complaint=complaint,
        new_status=ComplaintStatus.ASSIGNED,
        actor=admin,
        remarks=f"Assigned to worker {worker.full_name}.",
        notify_worker_id=worker.id,
    )
    db.session.commit()
    return assignment


def reassign_complaint(
    admin: User,
    assignment_id: int,
    payload: ReassignComplaintRequest,
) -> WorkerAssignment:
    """Transactionally close the previous active assignment and assign to a new worker."""
    current = db.session.get(WorkerAssignment, assignment_id)
    if current is None or not current.is_active:
        raise NotFoundError(f"Active assignment {assignment_id} was not found.")
    if current.worker_id == payload.new_worker_id:
        raise ValidationAppError("New worker must be different from the currently assigned worker.")

    complaint = db.session.get(Complaint, current.complaint_id)
    if complaint is None:
        raise NotFoundError("Associated complaint not found.")

    new_worker = get_worker_or_404(payload.new_worker_id)
    new_avail = _validate_worker_for_complaint(new_worker, complaint)

    # Release workload from previous worker
    prev_avail = db.session.execute(
        select(WorkerAvailability).where(WorkerAvailability.worker_id == current.worker_id)
    ).scalar_one_or_none()
    if prev_avail and prev_avail.current_active_assignments > 0:
        prev_avail.current_active_assignments -= 1
        if prev_avail.availability_status == AvailabilityStatus.BUSY:
            prev_avail.availability_status = AvailabilityStatus.AVAILABLE
            prev_avail.last_status_change_at = utc_now()

    current.assignment_status = AssignmentStatus.REASSIGNED
    current.is_active = False

    replacement = WorkerAssignment(
        complaint_id=complaint.id,
        worker_id=new_worker.id,
        assigned_by_id=admin.id,
        assignment_status=AssignmentStatus.ASSIGNED,
        instructions=(payload.instructions or current.instructions),
        due_date=current.due_date,
        is_active=True,
    )
    db.session.add(replacement)

    new_avail.current_active_assignments += 1
    if new_avail.current_active_assignments >= new_avail.max_active_assignments:
        new_avail.availability_status = AvailabilityStatus.BUSY

    transition_complaint_status(
        complaint=complaint,
        new_status=ComplaintStatus.ASSIGNED,
        actor=admin,
        remarks=payload.reason or f"Reassigned to worker {new_worker.full_name}.",
        notify_worker_id=new_worker.id,
    )
    db.session.commit()
    return replacement


def start_assigned_work(worker: User, assignment_id: int) -> WorkerAssignment:
    """Assigned worker marks work as In Progress."""
    assignment = db.session.get(WorkerAssignment, assignment_id)
    if assignment is None or not assignment.is_active:
        raise NotFoundError(f"Active assignment {assignment_id} was not found.")
    if assignment.worker_id != worker.id:
        raise AuthorizationError("You may only start work on your own assigned tasks.")

    complaint = db.session.get(Complaint, assignment.complaint_id)
    if complaint is None:
        raise NotFoundError("Associated complaint not found.")

    now = utc_now()
    assignment.assignment_status = AssignmentStatus.IN_PROGRESS
    assignment.accepted_at = assignment.accepted_at or now
    assignment.started_at = assignment.started_at or now

    transition_complaint_status(
        complaint=complaint,
        new_status=ComplaintStatus.IN_PROGRESS,
        actor=worker,
        remarks=f"Maintenance work started by {worker.full_name}.",
    )
    db.session.commit()
    return assignment


def submit_repair_work(
    worker: User,
    assignment_id: int,
    completion_description: str,
    evidence_files: list[FileStorage],
) -> tuple[WorkerAssignment, list[RepairEvidence]]:
    """Assigned worker uploads repair evidence and moves complaint to Work Submitted."""
    assignment = db.session.get(WorkerAssignment, assignment_id)
    if assignment is None or not assignment.is_active:
        raise NotFoundError(f"Active assignment {assignment_id} was not found.")
    if assignment.worker_id != worker.id:
        raise AuthorizationError("You may only submit work for your own assigned tasks.")
    if not completion_description or len(completion_description.strip()) < 5:
        raise ValidationAppError("A completion description (at least 5 characters) is required.")
    if not evidence_files:
        raise ValidationAppError("At least one repair evidence image is required.")

    complaint = db.session.get(Complaint, assignment.complaint_id)
    if complaint is None:
        raise NotFoundError("Associated complaint not found.")

    saved_evidence: list[RepairEvidence] = []
    for file_item in evidence_files:
        processed, stored = validate_and_store_private_image(
            file_item, folder=f"evidence/{complaint.complaint_code}"
        )
        ev = RepairEvidence(
            assignment_id=assignment.id,
            complaint_id=complaint.id,
            submitted_by_id=worker.id,
            storage_key=stored.storage_key,
            file_url="/api/v1/assignments/evidence/private",
            mime_type=processed.mime_type,
            file_size_bytes=processed.file_size_bytes,
            evidence_type="after_repair",
            notes=completion_description.strip(),
        )
        db.session.add(ev)
        db.session.flush()
        ev.file_url = f"/api/v1/assignments/{assignment.id}/evidence/{ev.id}/file"
        saved_evidence.append(ev)

    assignment.assignment_status = AssignmentStatus.SUBMITTED
    transition_complaint_status(
        complaint=complaint,
        new_status=ComplaintStatus.WORK_SUBMITTED,
        actor=worker,
        remarks=completion_description.strip(),
    )
    db.session.commit()
    return assignment, saved_evidence


def get_authorized_evidence_file(
    user: User,
    assignment_id: int,
    evidence_id: int,
) -> tuple[RepairEvidence, bytes]:
    """Stream private repair evidence only to Admin, assigned Worker, or Complaint Citizen."""
    ev = db.session.execute(
        select(RepairEvidence).where(
            RepairEvidence.id == evidence_id,
            RepairEvidence.assignment_id == assignment_id,
        )
    ).scalar_one_or_none()
    if ev is None:
        raise NotFoundError(f"Repair evidence {evidence_id} not found.")

    complaint = db.session.get(Complaint, ev.complaint_id)
    if user.role == UserRole.CITIZEN and (complaint is None or complaint.citizen_id != user.id):
        raise AuthorizationError("You do not have permission to view this repair evidence.")
    if user.role == UserRole.WORKER and ev.submitted_by_id != user.id:
        raise AuthorizationError("You may only view your own submitted repair evidence.")

    return ev, read_private_file_bytes(ev.storage_key)
