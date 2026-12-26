"""Consistent REST API response envelope builders."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from flask import current_app, jsonify


def _build_meta(extra: dict[str, Any] | None = None) -> dict[str, Any]:
    meta: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "version": current_app.config.get("API_VERSION", "v1"),
    }
    if extra:
        meta.update(extra)
    return meta


def success_response(
    data: Any = None,
    message: str = "OK",
    status_code: int = 200,
    meta: dict[str, Any] | None = None,
):
    """Return a standardized successful JSON response."""
    payload = {
        "success": True,
        "message": message,
        "data": data,
        "meta": _build_meta(meta),
    }
    return jsonify(payload), status_code


def error_response(
    code: str,
    message: str,
    status_code: int = 400,
    details: Any = None,
):
    """Return a standardized error JSON response."""
    error_body: dict[str, Any] = {
        "code": code,
        "message": message,
    }
    if details is not None:
        error_body["details"] = details

    payload = {
        "success": False,
        "error": error_body,
        "meta": _build_meta(),
    }
    return jsonify(payload), status_code
