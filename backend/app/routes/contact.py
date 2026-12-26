"""Public contact inquiry API route (/api/v1/contact)."""

from __future__ import annotations

from flask import Blueprint, request
from pydantic import BaseModel, EmailStr, Field

from extensions import db, limiter
from app.services.audit_service import record_audit_event
from app.utils.responses import success_response

contact_bp = Blueprint("contact", __name__, url_prefix="/api/v1/contact")


class ContactInquiryRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=3, max_length=150)
    message: str = Field(min_length=10, max_length=2000)


@contact_bp.post("")
@contact_bp.post("/")
@limiter.limit("10 per hour")
def submit_contact_inquiry():
    """Validate and record a public contact inquiry in the database audit log."""
    payload = ContactInquiryRequest.model_validate(request.get_json(silent=True) or {})
    entry = record_audit_event(
        action="public.contact_submitted",
        entity_type="contact_inquiry",
        metadata={
            "full_name": payload.full_name.strip(),
            "email": payload.email.strip().lower(),
            "subject": payload.subject.strip(),
            "message": payload.message.strip(),
        },
    )
    db.session.commit()
    return success_response(
        data={"reference_id": f"INQ-{entry.id:05d}", "received": True},
        message="Your message has been received. Our operations desk will follow up shortly.",
        status_code=201,
    )
