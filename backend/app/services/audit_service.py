"""Audit logging service for recording security and lifecycle events."""

from __future__ import annotations

from typing import Any

from flask import request

from extensions import db
from app.models.system import AuditLog


def record_audit_event(
    action: str,
    entity_type: str,
    entity_id: str | int | None = None,
    actor_id: int | None = None,
    metadata: dict[str, Any] | None = None,
) -> AuditLog:
    """Create and stage an AuditLog record in the active database session."""
    ip_address = request.remote_addr if request else None
    user_agent = (request.headers.get("User-Agent", "")[:255]) if request else None

    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        ip_address=ip_address,
        user_agent=user_agent,
        metadata_json=metadata,
    )
    db.session.add(entry)
    return entry
