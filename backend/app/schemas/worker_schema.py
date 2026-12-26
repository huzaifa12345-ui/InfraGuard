"""Worker management and assignment Pydantic request schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class CreateWorkerRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default="Public Works", max_length=100)
    employee_code: str | None = Field(default=None, max_length=50)
    service_zone: str | None = Field(default=None, max_length=100)
    specialization: Literal["road_repair", "drainage", "general"] = "general"
    max_active_assignments: int = Field(default=5, ge=1, le=20)


class UpdateWorkerRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=100)
    service_zone: str | None = Field(default=None, max_length=100)
    specialization: Literal["road_repair", "drainage", "general"] | None = None
    max_active_assignments: int | None = Field(default=None, ge=1, le=20)


class WorkerAccountStatusRequest(BaseModel):
    is_active: bool


class AdminResetWorkerPasswordRequest(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


class UpdateWorkerAvailabilityRequest(BaseModel):
    availability_status: Literal["available", "busy", "on_leave", "offline"]
    service_zone: str | None = Field(default=None, max_length=100)


class AssignComplaintRequest(BaseModel):
    complaint_code: str = Field(min_length=5, max_length=32)
    worker_id: int = Field(ge=1)
    instructions: str | None = Field(default=None, max_length=1500)
    due_date: datetime | None = None


class ReassignComplaintRequest(BaseModel):
    new_worker_id: int = Field(ge=1)
    reason: str | None = Field(default=None, max_length=1000)
    instructions: str | None = Field(default=None, max_length=1500)
