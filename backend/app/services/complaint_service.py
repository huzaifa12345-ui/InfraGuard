"""Complaint lifecycle, ownership enforcement, review, verification, and image services."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.orm import selectinload
from werkzeug.datastructures import FileStorage

from extensions import db
from app.models.assignment import RepairEvidence, WorkerAssignment
from app.models.base import (
    AssignmentStatus,
    AvailabilityStatus,
    ComplaintStatus,
    UserRole,
    VerificationStatus,
    utc_now,
)
from app.models.complaint import Complaint, ComplaintImage, StatusHistory
from app.models.user import User, WorkerAvailability
from app.schemas.complaint_schema import (
    CreateComplaintRequest,
    ReviewComplaintRequest,
    VerifyWorkRequest,
)
from app.services.audit_service import record_audit_event
from app.services.duplicate_service import assert_not_duplicate_on_create
from app.services.notification_service import create_notification, notify_active_admins
from app.services.priority_service import suggest_complaint_priority
from app.services.status_service import transition_complaint_status
from app.services.storage_service import read_private_file_bytes, validate_and_store_private_image
from app.utils.exceptions import AuthorizationError, NotFoundError, ValidationAppError
from app.utils.id_generator import generate_complaint_code


def _is_worker_assigned_to_complaint(worker_id: int, complaint_id: int) -> bool:
    assignment = db.session.execute(
        select(WorkerAssignment).where(
            WorkerAssignment.complaint_id == complaint_id,
            WorkerAssignment.worker_id == worker_id,
        )
    ).scalar_one_or_none()
    return assignment is not None


def assert_can_view_complaint(user: User, complaint: Complaint) -> None:
    """Enforce strict role & ownership authorization on private complaint records."""
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.CITIZEN and complaint.citizen_id == user.id:
        return
    if user.role == UserRole.WORKER and _is_worker_assigned_to_complaint(user.id, complaint.id):
        return
    raise AuthorizationError("You do not have permission to access this complaint.")


def create_complaint(
    citizen: User,
    payload: CreateComplaintRequest,
    image_files: list[FileStorage] | None = None,
) -> Complaint:
    """Create a complaint in 'pending' status with concurrency duplicate recheck, optional images, and notification."""
    assert_not_duplicate_on_create(
        citizen_id=citizen.id,
        category=payload.category,
        title=payload.title,
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )

    priority_hint = suggest_complaint_priority(
        category=payload.category,
        issue_type=payload.issue_type,
        text=f"{payload.title} {payload.description}",
    )

    complaint_code = generate_complaint_code()
    complaint = Complaint(
        complaint_code=complaint_code,
        citizen_id=citizen.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category,
        issue_type=payload.issue_type,
        severity=payload.priority,
        priority_score=float(priority_hint["rule_score"]),
        status=ComplaintStatus.PENDING,
        latitude=payload.latitude,
        longitude=payload.longitude,
        address=payload.address.strip() if payload.address else None,
        ward_or_zone=payload.ward_or_zone.strip() if payload.ward_or_zone else None,
    )
    db.session.add(complaint)
    db.session.flush()

    if image_files:
        for idx, img_file in enumerate(image_files):
            if not img_file or not img_file.filename:
                continue
            processed, stored = validate_and_store_private_image(
                img_file, folder=f"complaints/{complaint_code}"
            )
            db.session.add(
                ComplaintImage(
                    complaint_id=complaint.id,
                    uploaded_by_id=citizen.id,
                    storage_key=stored.storage_key,
                    file_url=f"/api/v1/complaints/{complaint_code}/images/private",
                    original_filename=img_file.filename,
                    mime_type=processed.mime_type,
                    file_size_bytes=processed.file_size_bytes,
                    width=processed.width,
                    height=processed.height,
                    image_hash=processed.sha256_hash,
                    image_type="citizen_report",
                    is_primary=(idx == 0),
                )
            )

    db.session.add(
        StatusHistory(
            complaint_id=complaint.id,
            changed_by_id=citizen.id,
            previous_status=None,
            new_status=ComplaintStatus.PENDING,
            remarks="Complaint submitted by citizen.",
        )
    )
    create_notification(
        user_id=citizen.id,
        title="Complaint Submitted",
        message=f"Your complaint {complaint_code} has been submitted and is pending review.",
        notification_type="submitted",
        complaint_id=complaint.id,
    )
    notify_active_admins(
        title="New Citizen Complaint",
        message=f"Complaint {complaint_code} ({complaint.category.replace('_', ' ')}) submitted for review.",
        notification_type="new_complaint",
        complaint_id=complaint.id,
    )
    record_audit_event(
        action="complaint.created",
        entity_type="complaint",
        entity_id=complaint.complaint_code,
        actor_id=citizen.id,
        metadata={
            "category": complaint.category,
            "issue_type": complaint.issue_type,
            "priority": complaint.severity,
        },
    )
    db.session.commit()
    return complaint


def list_complaints_for_user(
    user: User,
    status: str | None = None,
    category: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[Complaint]:
    """Return role-scoped complaints (citizens see own, workers see assigned, admins see all)."""
    stmt = select(Complaint).options(
        selectinload(Complaint.citizen),
        selectinload(Complaint.assignments).selectinload(WorkerAssignment.worker),
    )
    if user.role == UserRole.CITIZEN:
        stmt = stmt.where(Complaint.citizen_id == user.id)
    elif user.role == UserRole.WORKER:
        assigned_ids = select(WorkerAssignment.complaint_id).where(
            WorkerAssignment.worker_id == user.id
        )
        stmt = stmt.where(Complaint.id.in_(assigned_ids))

    if status:
        stmt = stmt.where(Complaint.status == status)
    if category:
        stmt = stmt.where(Complaint.category == category)

    stmt = stmt.order_by(desc(Complaint.created_at)).limit(limit).offset(offset)
    return list(db.session.execute(stmt).scalars().all())


def get_complaint_by_code(complaint_code: str) -> Complaint:
    """Fetch a single complaint by its human-readable code (e.g., IG-2026-00001)."""
    complaint = db.session.execute(
        select(Complaint).where(Complaint.complaint_code == complaint_code.strip().upper())
    ).scalar_one_or_none()
    if complaint is None:
        raise NotFoundError(f"Complaint '{complaint_code}' was not found.")
    return complaint


def add_complaint_image(
    user: User,
    complaint_code: str,
    file_storage: FileStorage,
    image_type: str = "citizen_report",
    caption: str | None = None,
) -> ComplaintImage:
    """Upload and attach a validated private image to an existing complaint."""
    complaint = get_complaint_by_code(complaint_code)
    if user.role == UserRole.CITIZEN and complaint.citizen_id != user.id:
        raise AuthorizationError("You may only upload images to your own complaints.")
    if user.role == UserRole.WORKER and not _is_worker_assigned_to_complaint(user.id, complaint.id):
        raise AuthorizationError("You may only upload images to complaints assigned to you.")

    processed, stored = validate_and_store_private_image(
        file_storage, folder=f"complaints/{complaint.complaint_code}"
    )
    image = ComplaintImage(
        complaint_id=complaint.id,
        uploaded_by_id=user.id,
        storage_key=stored.storage_key,
        file_url=f"/api/v1/complaints/{complaint.complaint_code}/images/private",
        original_filename=file_storage.filename,
        mime_type=processed.mime_type,
        file_size_bytes=processed.file_size_bytes,
        width=processed.width,
        height=processed.height,
        image_hash=processed.sha256_hash,
        image_type=image_type,
        caption=caption,
        is_primary=(len(complaint.images) == 0),
    )
    db.session.add(image)
    db.session.flush()
    image.file_url = f"/api/v1/complaints/{complaint.complaint_code}/images/{image.id}/file"
    db.session.commit()
    return image


def get_authorized_complaint_image(
    user: User,
    complaint_code: str,
    image_id: int,
) -> tuple[ComplaintImage, bytes]:
    """Verify RBAC/ownership and return private complaint image bytes."""
    complaint = get_complaint_by_code(complaint_code)
    assert_can_view_complaint(user, complaint)

    image = db.session.execute(
        select(ComplaintImage).where(
            ComplaintImage.id == image_id,
            ComplaintImage.complaint_id == complaint.id,
        )
    ).scalar_one_or_none()
    if image is None:
        raise NotFoundError(f"Image {image_id} not found for complaint {complaint.complaint_code}.")

    content = read_private_file_bytes(image.storage_key)
    return image, content


def review_complaint(
    admin: User,
    complaint_code: str,
    payload: ReviewComplaintRequest,
) -> Complaint:
    """Admin approves or rejects a pending complaint (rejection requires a reason)."""
    complaint = get_complaint_by_code(complaint_code)
    if payload.decision == "reject" and (not payload.remarks or len(payload.remarks.strip()) < 3):
        raise ValidationAppError("A clear rejection reason (at least 3 characters) is required.")
    if payload.priority:
        complaint.severity = payload.priority

    target_status = (
        ComplaintStatus.APPROVED if payload.decision == "approve" else ComplaintStatus.REJECTED
    )
    transition_complaint_status(
        complaint=complaint,
        new_status=target_status,
        actor=admin,
        remarks=payload.remarks or f"Complaint {payload.decision}d by administrator.",
    )
    db.session.commit()
    return complaint


def verify_submitted_work(
    admin: User,
    complaint_code: str,
    payload: VerifyWorkRequest,
) -> Complaint:
    """Admin verifies submitted repair work -> Resolved OR Returned for Correction."""
    complaint = get_complaint_by_code(complaint_code)
    if complaint.status != ComplaintStatus.WORK_SUBMITTED:
        raise ValidationAppError(
            f"Complaint {complaint.complaint_code} is in status '{complaint.status}', not 'work_submitted'."
        )

    active_assignment = db.session.execute(
        select(WorkerAssignment).where(
            WorkerAssignment.complaint_id == complaint.id,
            WorkerAssignment.is_active.is_(True),
        )
    ).scalar_one_or_none()

    evidence_items = list(
        db.session.execute(
            select(RepairEvidence).where(
                RepairEvidence.complaint_id == complaint.id,
                RepairEvidence.verification_status == VerificationStatus.PENDING,
            )
        )
        .scalars()
        .all()
    )

    now = utc_now()
    worker_id = active_assignment.worker_id if active_assignment else None

    if payload.decision == "return" and (not payload.remarks or len(payload.remarks.strip()) < 3):
        raise ValidationAppError("Correction remarks (at least 3 characters) are required when returning work.")

    if payload.decision == "approve":
        for ev in evidence_items:
            ev.verification_status = VerificationStatus.APPROVED
            ev.verified_by_id = admin.id
            ev.verified_at = now
            ev.verification_notes = payload.remarks

        if active_assignment:
            active_assignment.assignment_status = AssignmentStatus.COMPLETED
            active_assignment.completed_at = now
            active_assignment.is_active = False

            availability = db.session.execute(
                select(WorkerAvailability).where(
                    WorkerAvailability.worker_id == active_assignment.worker_id
                )
            ).scalar_one_or_none()
            if availability and availability.current_active_assignments > 0:
                availability.current_active_assignments -= 1
                if (
                    availability.availability_status == AvailabilityStatus.BUSY
                    and availability.current_active_assignments < availability.max_active_assignments
                ):
                    availability.availability_status = AvailabilityStatus.AVAILABLE

        transition_complaint_status(
            complaint=complaint,
            new_status=ComplaintStatus.RESOLVED,
            actor=admin,
            remarks=payload.remarks or "Repair verified and complaint resolved by administrator.",
            notify_worker_id=worker_id,
        )
    else:
        for ev in evidence_items:
            ev.verification_status = VerificationStatus.REJECTED
            ev.verified_by_id = admin.id
            ev.verified_at = now
            ev.verification_notes = payload.remarks

        if active_assignment:
            active_assignment.assignment_status = AssignmentStatus.IN_PROGRESS

        transition_complaint_status(
            complaint=complaint,
            new_status=ComplaintStatus.RETURNED_FOR_CORRECTION,
            actor=admin,
            remarks=payload.remarks or "Submitted repair work requires correction.",
            notify_worker_id=worker_id,
        )

    db.session.commit()
    return complaint
