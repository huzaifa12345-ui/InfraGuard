"""Complaint, photograph, image verification, duplicate & relationship models."""

from __future__ import annotations

from app.extensions import db
from app.models.constants import ComplaintStatus, PriorityLevel, VerificationDecision
from app.models.user import utcnow


class Complaint(db.Model):
    """Primary infrastructure issue record."""

    __tablename__ = "complaints"

    id = db.Column(db.Integer, primary_key=True)
    reference_code = db.Column(db.String(32), unique=True, nullable=False, index=True)
    reporter_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(80), nullable=False, index=True)
    predicted_category = db.Column(db.String(80), nullable=True)
    priority = db.Column(
        db.String(20), nullable=False, default=PriorityLevel.MEDIUM, index=True
    )
    status = db.Column(
        db.String(40), nullable=False, default=ComplaintStatus.PENDING_REVIEW, index=True
    )
    requires_manual_image_review = db.Column(db.Boolean, nullable=False, default=False)
    is_demo_record = db.Column(db.Boolean, nullable=False, default=False)

    # Geospatial coordinates and human-readable location
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    address_text = db.Column(db.String(255), nullable=False)
    ward_or_zone = db.Column(db.String(100), nullable=True, index=True)

    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
    resolved_at = db.Column(db.DateTime(timezone=True), nullable=True)

    # Relationships
    reporter = db.relationship(
        "User", back_populates="submitted_complaints", foreign_keys=[reporter_id]
    )
    photographs = db.relationship(
        "ComplaintPhotograph",
        back_populates="complaint",
        cascade="all, delete-orphan",
        lazy="select",
    )
    assignments = db.relationship(
        "Assignment",
        back_populates="complaint",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    status_history = db.relationship(
        "ComplaintStatusHistory",
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="ComplaintStatusHistory.created_at.asc()",
        lazy="select",
    )
    progress_updates = db.relationship(
        "MaintenanceProgressUpdate",
        back_populates="complaint",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    repair_evidence = db.relationship(
        "RepairEvidence",
        back_populates="complaint",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    linked_reporters = db.relationship(
        "LinkedComplaintReporter",
        back_populates="complaint",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    feedback = db.relationship(
        "CitizenFeedback",
        back_populates="complaint",
        uselist=False,
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        db.Index("ix_complaints_geo", "latitude", "longitude"),
        db.Index("ix_complaints_status_priority", "status", "priority"),
        db.CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_complaints_lat_range"),
        db.CheckConstraint(
            "longitude >= -180 AND longitude <= 180", name="ck_complaints_lon_range"
        ),
    )

    def __repr__(self) -> str:
        return f"<Complaint {self.reference_code} status={self.status!r}>"


class ComplaintPhotograph(db.Model):
    """Private uploaded photograph attached to a complaint."""

    __tablename__ = "complaint_photographs"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    uploaded_by_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    stored_filename = db.Column(db.String(255), unique=True, nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(64), nullable=False)
    file_size_bytes = db.Column(db.Integer, nullable=False)
    width_px = db.Column(db.Integer, nullable=True)
    height_px = db.Column(db.Integer, nullable=True)
    sha256_hash = db.Column(db.String(64), nullable=False, index=True)
    is_primary = db.Column(db.Boolean, nullable=False, default=True)
    uploaded_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    complaint = db.relationship("Complaint", back_populates="photographs")
    verification_result = db.relationship(
        "ImageVerificationResult",
        back_populates="photograph",
        uselist=False,
        cascade="all, delete-orphan",
    )


class ImageVerificationResult(db.Model):
    """ML and/or manual verification outcome for an uploaded complaint photograph."""

    __tablename__ = "image_verification_results"

    id = db.Column(db.Integer, primary_key=True)
    photograph_id = db.Column(
        db.Integer,
        db.ForeignKey("complaint_photographs.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    model_version = db.Column(db.String(64), nullable=False)
    decision = db.Column(
        db.String(32),
        nullable=False,
        default=VerificationDecision.UNCERTAIN,
        index=True,
    )
    confidence_score = db.Column(db.Float, nullable=False, default=0.0)
    predicted_label = db.Column(db.String(80), nullable=True)
    explanation = db.Column(db.String(255), nullable=True)
    reviewed_by_admin_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    photograph = db.relationship("ComplaintPhotograph", back_populates="verification_result")

    __table_args__ = (
        db.CheckConstraint(
            "confidence_score >= 0.0 AND confidence_score <= 1.0",
            name="ck_img_verify_confidence_range",
        ),
    )


class DuplicateComplaintMatch(db.Model):
    """Potential or confirmed duplicate relationship between two complaints."""

    __tablename__ = "duplicate_complaint_matches"

    id = db.Column(db.Integer, primary_key=True)
    source_complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    matched_complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    similarity_score = db.Column(db.Float, nullable=False)
    distance_meters = db.Column(db.Float, nullable=True)
    resolution_status = db.Column(db.String(32), nullable=False, default="flagged")
    detected_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        db.UniqueConstraint(
            "source_complaint_id",
            "matched_complaint_id",
            name="uq_duplicate_complaint_pair",
        ),
        db.CheckConstraint(
            "source_complaint_id <> matched_complaint_id",
            name="ck_duplicate_not_self",
        ),
    )


class LinkedComplaintReporter(db.Model):
    """Additional citizens who confirmed or subscribed to an existing complaint."""

    __tablename__ = "linked_complaint_reporters"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    note = db.Column(db.String(255), nullable=True)
    linked_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    complaint = db.relationship("Complaint", back_populates="linked_reporters")

    __table_args__ = (
        db.UniqueConstraint("complaint_id", "user_id", name="uq_linked_reporter_per_complaint"),
    )


class RelatedInfrastructureIssue(db.Model):
    """Cross-reference between nearby or causally related infrastructure issues."""

    __tablename__ = "related_infrastructure_issues"

    id = db.Column(db.Integer, primary_key=True)
    primary_complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    related_complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    relationship_type = db.Column(db.String(50), nullable=False, default="nearby_cluster")
    notes = db.Column(db.String(255), nullable=True)
    created_by_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        db.UniqueConstraint(
            "primary_complaint_id",
            "related_complaint_id",
            name="uq_related_issue_pair",
        ),
        db.CheckConstraint(
            "primary_complaint_id <> related_complaint_id",
            name="ck_related_not_self",
        ),
    )
