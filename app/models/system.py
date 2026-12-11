"""AdministrativeAuditLog and ApplicationSetting models."""

from __future__ import annotations

from app.extensions import db
from app.models.user import utcnow


class AdministrativeAuditLog(db.Model):
    """Security and governance audit log for administrative and privileged actions."""

    __tablename__ = "administrative_audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action = db.Column(db.String(100), nullable=False, index=True)
    target_type = db.Column(db.String(60), nullable=False)
    target_id = db.Column(db.String(64), nullable=True)
    details = db.Column(db.Text, nullable=True)
    ip_address = db.Column(db.String(64), nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )

    actor = db.relationship("User", foreign_keys=[actor_id])


class ApplicationSetting(db.Model):
    """Key-value operational configuration stored in the database."""

    __tablename__ = "application_settings"

    id = db.Column(db.Integer, primary_key=True)
    setting_key = db.Column(db.String(100), unique=True, nullable=False, index=True)
    setting_value = db.Column(db.Text, nullable=False)
    value_type = db.Column(db.String(20), nullable=False, default="string")
    description = db.Column(db.String(255), nullable=True)
    updated_by_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class SupportInquiry(db.Model):
    """Persisted public support & contact inbox messages."""

    __tablename__ = "support_inquiries"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    sender_name = db.Column(db.String(120), nullable=True)
    sender_email = db.Column(db.String(180), nullable=True)
    topic = db.Column(db.String(100), nullable=False, default="General Inquiry")
    message = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(24), nullable=False, default="open", index=True)
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
