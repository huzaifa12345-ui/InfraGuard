"""Complaint, ComplaintSequence, ComplaintImage, StatusHistory, and DuplicateDetectionAttempt models."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from extensions import db
from app.models.base import (
    ComplaintCategory,
    ComplaintIssueType,
    ComplaintSeverity,
    ComplaintStatus,
    TimestampMixin,
    utc_now,
)


class ComplaintSequence(db.Model):
    """Per-year atomic counter backing collision-free IDs like IG-2026-00001."""

    __tablename__ = "complaint_sequences"

    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    last_number: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )


class Complaint(TimestampMixin, db.Model):
    """Core infrastructure complaint reported by a citizen."""

    __tablename__ = "complaints"
    __table_args__ = (
        CheckConstraint(f"category IN {ComplaintCategory.ALL}", name="valid_complaint_category"),
        CheckConstraint(f"issue_type IN {ComplaintIssueType.ALL}", name="valid_complaint_issue_type"),
        CheckConstraint(f"severity IN {ComplaintSeverity.ALL}", name="valid_complaint_severity"),
        CheckConstraint(f"status IN {ComplaintStatus.ALL}", name="valid_complaint_status"),
        CheckConstraint("latitude >= -90 AND latitude <= 90", name="valid_latitude"),
        CheckConstraint("longitude >= -180 AND longitude <= 180", name="valid_longitude"),
        Index("ix_complaints_status_severity", "status", "severity"),
        Index("ix_complaints_geo", "latitude", "longitude"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    citizen_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    issue_type: Mapped[str] = mapped_column(
        String(50),
        index=True,
        default=ComplaintIssueType.OTHER,
        nullable=False,
    )
    severity: Mapped[str] = mapped_column(
        String(20),
        index=True,
        default=ComplaintSeverity.MEDIUM,
        nullable=False,
    )
    priority_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    status: Mapped[str] = mapped_column(
        String(30),
        index=True,
        default=ComplaintStatus.PENDING,
        nullable=False,
    )
    latitude: Mapped[Decimal] = mapped_column(Numeric(10, 7), nullable=False)
    longitude: Mapped[Decimal] = mapped_column(Numeric(10, 7), nullable=False)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    ward_or_zone: Mapped[str | None] = mapped_column(String(100), index=True, nullable=True)
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    duplicate_of_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Relationships
    citizen = relationship("User", back_populates="complaints", foreign_keys=[citizen_id])
    duplicate_of = relationship("Complaint", remote_side=[id], backref="duplicate_reports")
    images = relationship("ComplaintImage", back_populates="complaint", cascade="all, delete-orphan")
    assignments = relationship("WorkerAssignment", back_populates="complaint", cascade="all, delete-orphan")
    status_history = relationship(
        "StatusHistory",
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="StatusHistory.created_at.asc()",
    )
    repair_evidence = relationship("RepairEvidence", back_populates="complaint", cascade="all, delete-orphan")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_code": self.complaint_code,
            "citizen_id": self.citizen_id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "issue_type": self.issue_type,
            "priority": self.severity,
            "severity": self.severity,
            "priority_score": self.priority_score,
            "status": self.status,
            "latitude": float(self.latitude),
            "longitude": float(self.longitude),
            "address": self.address,
            "ward_or_zone": self.ward_or_zone,
            "is_duplicate": self.is_duplicate,
            "duplicate_of_id": self.duplicate_of_id,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ComplaintImage(db.Model):
    """Photo attachments submitted with a citizen complaint."""

    __tablename__ = "complaint_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    uploaded_by_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    file_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    original_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_hash: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    image_type: Mapped[str] = mapped_column(String(40), default="citizen_report", nullable=False)
    caption: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    complaint = relationship("Complaint", back_populates="images")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "image_type": self.image_type,
            "original_filename": self.original_filename,
            "mime_type": self.mime_type,
            "file_size_bytes": self.file_size_bytes,
            "width": self.width,
            "height": self.height,
            "caption": self.caption,
            "is_primary": self.is_primary,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class StatusHistory(db.Model):
    """Immutable lifecycle audit trail for every complaint status transition."""

    __tablename__ = "status_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    complaint_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    changed_by_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    previous_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    new_status: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        index=True,
        nullable=False,
    )

    complaint = relationship("Complaint", back_populates="status_history")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "changed_by_id": self.changed_by_id,
            "previous_status": self.previous_status,
            "new_status": self.new_status,
            "remarks": self.remarks,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class DuplicateDetectionAttempt(db.Model):
    """Records ML/geospatial duplicate detection evaluations on incoming complaints."""

    __tablename__ = "duplicate_detection_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_complaint_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        index=True,
        nullable=True,
    )
    matched_complaint_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("complaints.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    submitted_by_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    text_similarity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    geo_distance_meters: Mapped[float | None] = mapped_column(Float, nullable=True)
    combined_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    threshold_used: Mapped[float] = mapped_column(Float, default=0.75, nullable=False)
    flagged_as_duplicate: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    resolution_decision: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    model_version: Mapped[str] = mapped_column(String(50), default="tfidf-geo-v1", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        index=True,
        nullable=False,
    )
