"""WorkerAssignment and RepairEvidence database models."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from extensions import db
from app.models.base import AssignmentStatus, TimestampMixin, VerificationStatus, utc_now


class WorkerAssignment(TimestampMixin, db.Model):
    """Links a complaint to an assigned maintenance worker and tracks execution."""

    __tablename__ = "worker_assignments"
    __table_args__ = (
        CheckConstraint(
            f"assignment_status IN {AssignmentStatus.ALL}",
            name="valid_assignment_status",
        ),
        Index("ix_assignments_worker_status", "worker_id", "assignment_status"),
        Index("ix_assignments_complaint_active", "complaint_id", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    worker_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    assigned_by_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    assignment_status: Mapped[str] = mapped_column(
        String(30),
        index=True,
        default=AssignmentStatus.ASSIGNED,
        nullable=False,
    )
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)

    complaint = relationship("Complaint", back_populates="assignments")
    worker = relationship("User", back_populates="assignments", foreign_keys=[worker_id])
    assigned_by = relationship("User", foreign_keys=[assigned_by_id])
    evidence_items = relationship(
        "RepairEvidence",
        back_populates="assignment",
        cascade="all, delete-orphan",
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "worker_id": self.worker_id,
            "assigned_by_id": self.assigned_by_id,
            "assignment_status": self.assignment_status,
            "instructions": self.instructions,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "accepted_at": self.accepted_at.isoformat() if self.accepted_at else None,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class RepairEvidence(db.Model):
    """Photo proof and notes uploaded by a worker upon performing maintenance."""

    __tablename__ = "repair_evidence"
    __table_args__ = (
        CheckConstraint(
            f"verification_status IN {VerificationStatus.ALL}",
            name="valid_verification_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    assignment_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("worker_assignments.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    complaint_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    submitted_by_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    file_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    evidence_type: Mapped[str] = mapped_column(String(30), default="after_repair", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    captured_latitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    captured_longitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(30),
        index=True,
        default=VerificationStatus.PENDING,
        nullable=False,
    )
    verified_by_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    assignment = relationship("WorkerAssignment", back_populates="evidence_items")
    complaint = relationship("Complaint", back_populates="repair_evidence")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "assignment_id": self.assignment_id,
            "complaint_id": self.complaint_id,
            "submitted_by_id": self.submitted_by_id,
            "mime_type": self.mime_type,
            "file_size_bytes": self.file_size_bytes,
            "evidence_type": self.evidence_type,
            "notes": self.notes,
            "verification_status": self.verification_status,
            "verified_by_id": self.verified_by_id,
            "verified_at": self.verified_at.isoformat() if self.verified_at else None,
            "verification_notes": self.verification_notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
