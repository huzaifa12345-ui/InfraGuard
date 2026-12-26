"""Exports all SQLAlchemy models for application and Alembic discovery."""

from app.models.assignment import RepairEvidence, WorkerAssignment
from app.models.base import (
    AssignmentStatus,
    AvailabilityStatus,
    ComplaintCategory,
    ComplaintIssueType,
    ComplaintSeverity,
    ComplaintStatus,
    TimestampMixin,
    UserRole,
    VerificationStatus,
)
from app.models.complaint import (
    Complaint,
    ComplaintImage,
    ComplaintSequence,
    DuplicateDetectionAttempt,
    StatusHistory,
)
from app.models.system import AuditLog, Notification
from app.models.user import User, WorkerAvailability

__all__ = [
    "AssignmentStatus",
    "AuditLog",
    "AvailabilityStatus",
    "Complaint",
    "ComplaintCategory",
    "ComplaintImage",
    "ComplaintSequence",
    "ComplaintSeverity",
    "ComplaintStatus",
    "DuplicateDetectionAttempt",
    "Notification",
    "RepairEvidence",
    "StatusHistory",
    "TimestampMixin",
    "User",
    "UserRole",
    "VerificationStatus",
    "WorkerAssignment",
    "WorkerAvailability",
]
