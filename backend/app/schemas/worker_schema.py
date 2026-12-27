"""Worker management and assignment Pydantic request schemas with strict security validation."""

from __future__ import annotations

from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

# Common mistyped or invalid placeholder email domains rejected during worker onboarding
BLOCKED_TYPO_DOMAINS: dict[str, str] = {
    "gmial.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gnail.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.con": "gmail.com",
    "gmal.com": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahoo.con": "yahoo.com",
    "hotmial.com": "hotmail.com",
    "hotmail.con": "hotmail.com",
    "outlok.com": "outlook.com",
    "outllok.com": "outlook.com",
    "iclod.com": "icloud.com",
}

BLOCKED_FAKE_DOMAINS = {
    "test.local",
    "localhost",
    "invalid",
    "fake.com",
    "asdf.com",
    "mailinator.com",
    "tempmail.com",
    "guerrillamail.com",
    "yopmail.com",
}

PHONE_PATTERN = re.compile(r"^[+\d][\d\s\-()]{6,19}$")


def _validate_worker_email(value: str) -> str:
    clean = str(value).strip().lower()
    if " " in clean or ".." in clean:
        raise ValueError("Email address cannot contain spaces or consecutive dots.")
    parts = clean.split("@")
    if len(parts) != 2 or not parts[0] or "." not in parts[1]:
        raise ValueError("Please enter a valid email address with a real domain (e.g., name@domain.com).")
    local_part, domain = parts
    if len(local_part) < 2:
        raise ValueError("Email username before '@' must be at least 2 characters.")
    if domain in BLOCKED_TYPO_DOMAINS:
        suggestion = BLOCKED_TYPO_DOMAINS[domain]
        raise ValueError(f"Email domain '{domain}' looks like a typo. Did you mean '@{suggestion}'?")
    if domain in BLOCKED_FAKE_DOMAINS:
        raise ValueError(f"Disposable or placeholder domain '{domain}' is not allowed for worker accounts.")
    tld = domain.rsplit(".", 1)[-1]
    if len(tld) < 2 or not tld.isalpha():
        raise ValueError("Email domain must end with a valid top-level domain (e.g., .com, .org, .pk).")
    return clean


def _validate_strong_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must include at least one uppercase letter (A-Z).")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must include at least one lowercase letter (a-z).")
    if not re.search(r"\d", value):
        raise ValueError("Password must include at least one number (0-9).")
    return value


def _validate_optional_phone(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    clean = value.strip()
    digits_only = re.sub(r"\D", "", clean)
    if not PHONE_PATTERN.match(clean) or len(digits_only) < 7 or len(digits_only) > 15:
        raise ValueError("Phone number must contain 7 to 15 digits (e.g., +92 300 1234567).")
    return clean


class CreateWorkerRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    confirm_email: EmailStr | None = None
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default="Public Works", max_length=100)
    employee_code: str | None = Field(default=None, max_length=50)
    service_zone: str | None = Field(default=None, max_length=100)
    specialization: Literal["road_repair", "drainage", "general"] = "general"
    max_active_assignments: int = Field(default=5, ge=1, le=20)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: EmailStr) -> str:
        return _validate_worker_email(str(v))

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str | None) -> str | None:
        return _validate_optional_phone(v)

    @model_validator(mode="after")
    def check_confirm_email_matches(self) -> "CreateWorkerRequest":
        if self.confirm_email is not None:
            if str(self.confirm_email).strip().lower() != str(self.email).strip().lower():
                raise ValueError("Confirm Email does not match Email Address.")
        return self


class UpdateWorkerRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=100)
    service_zone: str | None = Field(default=None, max_length=100)
    specialization: Literal["road_repair", "drainage", "general"] | None = None
    max_active_assignments: int | None = Field(default=None, ge=1, le=20)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str | None) -> str | None:
        return _validate_optional_phone(v)


class WorkerAccountStatusRequest(BaseModel):
    is_active: bool


class AdminResetWorkerPasswordRequest(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)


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


class CancelAssignmentRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)
