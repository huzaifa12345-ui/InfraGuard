"""User and WorkerProfile relational models."""

from __future__ import annotations

from datetime import datetime, timezone

from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db, login_manager
from app.models.constants import UserRole


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    """Core account table supporting citizens, administrators, and field workers."""

    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(32), nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default=UserRole.CITIZEN, index=True)
    is_active_account = db.Column(db.Boolean, nullable=False, default=True)
    is_demo_account = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
    last_login_at = db.Column(db.DateTime(timezone=True), nullable=True)

    # Relationships
    worker_profile = db.relationship(
        "WorkerProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    submitted_complaints = db.relationship(
        "Complaint",
        back_populates="reporter",
        foreign_keys="Complaint.reporter_id",
        lazy="dynamic",
    )
    notifications = db.relationship(
        "Notification",
        back_populates="recipient",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    __table_args__ = (
        db.CheckConstraint(
            f"role IN ('{UserRole.CITIZEN}', '{UserRole.ADMIN}', '{UserRole.WORKER}')",
            name="ck_users_valid_role",
        ),
    )

    @property
    def is_active(self) -> bool:
        return bool(self.is_active_account)

    def set_password(self, raw_password: str) -> None:
        """Hash password using scrypt with per-password random salt."""
        self.password_hash = generate_password_hash(raw_password, method="scrypt")

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def dashboard_endpoint(self) -> str:
        if self.role == UserRole.ADMIN:
            return "admin.dashboard"
        if self.role == UserRole.WORKER:
            return "worker.dashboard"
        return "citizen.dashboard"

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email!r} role={self.role!r}>"


class WorkerProfile(db.Model):
    """Operational profile for maintenance field workers."""

    __tablename__ = "worker_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    employee_code = db.Column(db.String(40), unique=True, nullable=False, index=True)
    specialization = db.Column(db.String(100), nullable=False, default="General Road & Drainage")
    service_zone = db.Column(db.String(100), nullable=False, default="Central District")
    is_available = db.Column(db.Boolean, nullable=False, default=True, index=True)
    availability_status = db.Column(
        db.String(20), nullable=False, default="Available", index=True
    )
    max_active_tasks = db.Column(db.Integer, nullable=False, default=5)
    completed_tasks_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="worker_profile")
    assignments = db.relationship(
        "Assignment",
        back_populates="worker_profile",
        lazy="dynamic",
    )

    __table_args__ = (
        db.CheckConstraint("max_active_tasks >= 1", name="ck_worker_max_active_positive"),
        db.CheckConstraint("completed_tasks_count >= 0", name="ck_worker_completed_nonneg"),
    )

    def __repr__(self) -> str:
        return f"<WorkerProfile code={self.employee_code!r} available={self.is_available}>"


class PasswordResetToken(db.Model):
    """Expiring, single-use password reset token stored strictly as SHA-256 hash."""

    __tablename__ = "password_reset_tokens"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    used_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    user = db.relationship("User", backref=db.backref("reset_tokens", cascade="all, delete-orphan"))

    def is_valid(self) -> bool:
        now = utcnow()
        exp = self.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        return self.used_at is None and exp > now


@login_manager.user_loader
def load_user(user_id: str) -> User | None:
    try:
        return db.session.get(User, int(user_id))
    except (TypeError, ValueError):
        return None
