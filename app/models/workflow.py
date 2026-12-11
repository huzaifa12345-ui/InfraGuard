"""Assignment, maintenance progress, repair evidence, and status history models."""

from __future__ import annotations

from app.extensions import db
from app.models.user import utcnow


class Assignment(db.Model):
    """Links an approved complaint to a field worker."""

    __tablename__ = "assignments"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    worker_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("worker_profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_by_admin_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    instructions = db.Column(db.Text, nullable=True)
    due_date = db.Column(db.DateTime(timezone=True), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    assigned_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    accepted_at = db.Column(db.DateTime(timezone=True), nullable=True)
    started_at = db.Column(db.DateTime(timezone=True), nullable=True)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)

    complaint = db.relationship("Complaint", back_populates="assignments")
    worker_profile = db.relationship("WorkerProfile", back_populates="assignments")


class MaintenanceProgressUpdate(db.Model):
    """Field progress notes recorded by maintenance workers during repair."""

    __tablename__ = "maintenance_progress_updates"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assignment_id = db.Column(
        db.Integer,
        db.ForeignKey("assignments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    worker_user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    update_summary = db.Column(db.String(200), nullable=False)
    details = db.Column(db.Text, nullable=True)
    percent_complete = db.Column(db.Integer, nullable=False, default=0)
    is_delay = db.Column(db.Boolean, nullable=False, default=False)
    estimated_completion_date = db.Column(db.Date, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    complaint = db.relationship("Complaint", back_populates="progress_updates")

    __table_args__ = (
        db.CheckConstraint(
            "percent_complete >= 0 AND percent_complete <= 100",
            name="ck_progress_percent_range",
        ),
    )


class RepairEvidence(db.Model):
    """Post-repair photographic evidence uploaded by workers for admin verification."""

    __tablename__ = "repair_evidence"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assignment_id = db.Column(
        db.Integer,
        db.ForeignKey("assignments.id", ondelete="SET NULL"),
        nullable=True,
    )
    uploaded_by_worker_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    stored_filename = db.Column(db.String(255), unique=True, nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(64), nullable=False)
    file_size_bytes = db.Column(db.Integer, nullable=False)
    evidence_type = db.Column(db.String(20), nullable=False, default="after", index=True)
    caption = db.Column(db.String(255), nullable=True)
    verified_by_admin_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verification_status = db.Column(db.String(32), nullable=False, default="pending")
    verification_remarks = db.Column(db.String(255), nullable=True)
    uploaded_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    verified_at = db.Column(db.DateTime(timezone=True), nullable=True)

    complaint = db.relationship("Complaint", back_populates="repair_evidence")


class ComplaintStatusHistory(db.Model):
    """Immutable audit trail of every server-enforced complaint status transition."""

    __tablename__ = "complaint_status_history"

    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    previous_status = db.Column(db.String(40), nullable=True)
    new_status = db.Column(db.String(40), nullable=False, index=True)
    changed_by_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    actor_role = db.Column(db.String(20), nullable=True)
    remarks = db.Column(db.Text, nullable=True)
    internal_note = db.Column(db.Text, nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )

    complaint = db.relationship("Complaint", back_populates="status_history")
    changed_by = db.relationship("User", foreign_keys=[changed_by_id])
