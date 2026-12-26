"""Shared SQLAlchemy model mixins, timestamps, and domain constants."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime
from sqlalchemy.orm import Mapped, mapped_column


def utc_now() -> datetime:
    """Return a timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class TimestampMixin:
    """Adds standard created_at and updated_at columns."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )


class UserRole:
    CITIZEN = "citizen"
    ADMIN = "admin"
    WORKER = "worker"
    ALL = (CITIZEN, ADMIN, WORKER)


class ComplaintCategory:
    ROAD_REPAIR = "road_repair"
    DRAINAGE = "drainage"
    OTHER = "other"
    ALL = (ROAD_REPAIR, DRAINAGE, OTHER)


class ComplaintIssueType:
    POTHOLE = "pothole"
    BROKEN_ROAD = "broken_road"
    ROAD_CRACK = "road_crack"
    DAMAGED_SURFACE = "damaged_surface"
    BLOCKED_DRAIN = "blocked_drain"
    WATERLOGGING = "waterlogging"
    OVERFLOWING_DRAIN = "overflowing_drain"
    BROKEN_MANHOLE = "broken_manhole"
    OTHER = "other"
    ALL = (
        POTHOLE,
        BROKEN_ROAD,
        ROAD_CRACK,
        DAMAGED_SURFACE,
        BLOCKED_DRAIN,
        WATERLOGGING,
        OVERFLOWING_DRAIN,
        BROKEN_MANHOLE,
        OTHER,
    )


class ComplaintSeverity:
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"
    ALL = (LOW, MEDIUM, HIGH, CRITICAL)


class ComplaintStatus:
    PENDING = "pending"
    APPROVED = "approved"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    WORK_SUBMITTED = "work_submitted"
    RETURNED_FOR_CORRECTION = "returned_for_correction"
    RESOLVED = "resolved"
    REJECTED = "rejected"
    ALL = (
        PENDING,
        APPROVED,
        ASSIGNED,
        IN_PROGRESS,
        WORK_SUBMITTED,
        RETURNED_FOR_CORRECTION,
        RESOLVED,
        REJECTED,
    )


class AvailabilityStatus:
    AVAILABLE = "available"
    BUSY = "busy"
    ON_LEAVE = "on_leave"
    OFFLINE = "offline"
    ALL = (AVAILABLE, BUSY, ON_LEAVE, OFFLINE)


class AssignmentStatus:
    ASSIGNED = "assigned"
    ACCEPTED = "accepted"
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    COMPLETED = "completed"
    REASSIGNED = "reassigned"
    CANCELLED = "cancelled"
    ALL = (ASSIGNED, ACCEPTED, IN_PROGRESS, SUBMITTED, COMPLETED, REASSIGNED, CANCELLED)


class VerificationStatus:
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    ALL = (PENDING, APPROVED, REJECTED)
