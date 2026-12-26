"""User and WorkerAvailability database models."""

from __future__ import annotations

from datetime import datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship
from werkzeug.security import check_password_hash, generate_password_hash

from extensions import db
from app.models.base import AvailabilityStatus, TimestampMixin, UserRole, utc_now


class User(TimestampMixin, db.Model):
    """Represents Citizens, Administrators, and Maintenance Workers."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            f"role IN {UserRole.ALL}",
            name="valid_user_role",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(30), index=True, nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), index=True, default=UserRole.CITIZEN, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    employee_code: Mapped[str | None] = mapped_column(String(50), unique=True, nullable=True)

    # Relationships
    complaints = relationship(
        "Complaint",
        back_populates="citizen",
        foreign_keys="Complaint.citizen_id",
        lazy="dynamic",
    )
    availability = relationship(
        "WorkerAvailability",
        back_populates="worker",
        uselist=False,
        cascade="all, delete-orphan",
    )
    assignments = relationship(
        "WorkerAssignment",
        back_populates="worker",
        foreign_keys="WorkerAssignment.worker_id",
        lazy="dynamic",
    )
    notifications = relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "role": self.role,
            "is_active": self.is_active,
            "is_verified": self.is_verified,
            "department": self.department,
            "employee_code": self.employee_code,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class WorkerAvailability(db.Model):
    """Tracks real-time operational capacity and shift status for maintenance workers."""

    __tablename__ = "worker_availability"
    __table_args__ = (
        CheckConstraint(
            f"availability_status IN {AvailabilityStatus.ALL}",
            name="valid_worker_availability_status",
        ),
        CheckConstraint("max_active_assignments >= 1", name="positive_max_assignments"),
        CheckConstraint("current_active_assignments >= 0", name="non_negative_active_assignments"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    worker_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    availability_status: Mapped[str] = mapped_column(
        String(30),
        index=True,
        default=AvailabilityStatus.AVAILABLE,
        nullable=False,
    )
    max_active_assignments: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    current_active_assignments: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    service_zone: Mapped[str | None] = mapped_column(String(100), index=True, nullable=True)
    specialization: Mapped[str | None] = mapped_column(String(100), nullable=True)
    current_latitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    current_longitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    shift_start: Mapped[time | None] = mapped_column(Time, nullable=True)
    shift_end: Mapped[time | None] = mapped_column(Time, nullable=True)
    last_status_change_at: Mapped[datetime] = mapped_column(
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

    worker = relationship("User", back_populates="availability")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "worker_id": self.worker_id,
            "availability_status": self.availability_status,
            "max_active_assignments": self.max_active_assignments,
            "current_active_assignments": self.current_active_assignments,
            "service_zone": self.service_zone,
            "specialization": self.specialization,
            "current_latitude": float(self.current_latitude) if self.current_latitude is not None else None,
            "current_longitude": float(self.current_longitude) if self.current_longitude is not None else None,
            "shift_start": self.shift_start.isoformat() if self.shift_start else None,
            "shift_end": self.shift_end.isoformat() if self.shift_end else None,
            "last_status_change_at": self.last_status_change_at.isoformat() if self.last_status_change_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
