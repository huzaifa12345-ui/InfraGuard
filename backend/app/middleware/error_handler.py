"""Centralized HTTP and domain exception handlers."""

from __future__ import annotations

from flask import Flask
from flask_limiter.errors import RateLimitExceeded
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import HTTPException

from app.utils.exceptions import AppError
from app.utils.responses import error_response


def register_error_handlers(app: Flask) -> None:
    """Attach global error handlers so every API error uses the standard envelope."""

    @app.errorhandler(AppError)
    def handle_app_error(err: AppError):
        return error_response(
            code=err.code,
            message=err.message,
            status_code=err.status_code,
            details=err.details,
        )

    @app.errorhandler(PydanticValidationError)
    def handle_pydantic_error(err: PydanticValidationError):
        return error_response(
            code="VALIDATION_ERROR",
            message="Request validation failed.",
            status_code=422,
            details=err.errors(include_url=False),
        )

    @app.errorhandler(RateLimitExceeded)
    def handle_rate_limit(err: RateLimitExceeded):
        return error_response(
            code="RATE_LIMIT_EXCEEDED",
            message=f"Too many requests. Limit: {err.description}",
            status_code=429,
        )

    @app.errorhandler(IntegrityError)
    def handle_integrity_error(err: IntegrityError):
        app.logger.warning("Database integrity error: %s", err)
        return error_response(
            code="DATABASE_CONFLICT",
            message="The request violates a database uniqueness or relationship constraint.",
            status_code=409,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        return error_response(
            code=(err.name or "HTTP_ERROR").upper().replace(" ", "_"),
            message=err.description or "HTTP error occurred.",
            status_code=err.code or 500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_exception(err: Exception):
        app.logger.exception("Unhandled server exception: %s", err)
        return error_response(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected internal server error occurred.",
            status_code=500,
        )
