"""Object-level permission checks enforcing strict role and data isolation."""

from __future__ import annotations

from app.models.complaint import Complaint, ComplaintPhotograph, LinkedComplaintReporter
from app.models.constants import UserRole
from app.models.user import User
from app.models.workflow import Assignment, RepairEvidence


def can_access_complaint(user: User, complaint: Complaint) -> bool:
    """Return True only if user is authorized to view this complaint record."""
    if not user or not getattr(user, "is_authenticated", False):
        return False

    if user.role == UserRole.ADMIN:
        return True

    if user.role == UserRole.CITIZEN:
        if complaint.reporter_id == user.id:
            return True
        linked = LinkedComplaintReporter.query.filter_by(
            complaint_id=complaint.id, user_id=user.id
        ).first()
        return linked is not None

    if user.role == UserRole.WORKER:
        profile = user.worker_profile
        if profile is None:
            return False
        assignment = Assignment.query.filter_by(
            complaint_id=complaint.id, worker_profile_id=profile.id
        ).first()
        return assignment is not None

    return False


def can_access_assignment(user: User, assignment: Assignment) -> bool:
    """Return True only if user is the assigned worker or an administrator."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if user.role == UserRole.ADMIN:
        return True
    if user.role == UserRole.WORKER and user.worker_profile is not None:
        return assignment.worker_profile_id == user.worker_profile.id
    return False


def can_access_photograph(user: User, photo: ComplaintPhotograph) -> bool:
    """Return True only if user is authorized to download a private complaint photo."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if user.role == UserRole.ADMIN:
        return True
    if photo.uploaded_by_id == user.id:
        return True
    if photo.complaint is not None:
        return can_access_complaint(user, photo.complaint)
    return False


def can_access_repair_evidence(user: User, evidence: RepairEvidence) -> bool:
    """Return True only if user is authorized to download private repair evidence."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if user.role == UserRole.ADMIN:
        return True
    if evidence.uploaded_by_worker_id == user.id:
        return True
    if evidence.complaint is not None:
        return can_access_complaint(user, evidence.complaint)
    return False
