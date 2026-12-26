"""Private image validation, storage, and authorized retrieval service."""

from __future__ import annotations

from flask import current_app
from werkzeug.datastructures import FileStorage

from app.storage import get_storage_backend
from app.storage.base import StoredObject
from app.utils.exceptions import NotFoundError, ValidationAppError
from app.utils.image_processor import ProcessedImage, process_uploaded_image


def validate_and_store_private_image(
    file_storage: FileStorage,
    folder: str,
) -> tuple[ProcessedImage, StoredObject]:
    """Validate real image bytes, enforce size & MIME limits, and store privately."""
    if file_storage is None or not file_storage.filename:
        raise ValidationAppError("An image file is required.")

    raw_bytes = file_storage.read()
    if not raw_bytes:
        raise ValidationAppError("Uploaded image file is empty.")

    max_bytes = current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024)
    if len(raw_bytes) > max_bytes:
        raise ValidationAppError(
            f"Image exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB."
        )

    try:
        processed = process_uploaded_image(raw_bytes)
    except Exception as exc:
        raise ValidationAppError(
            f"Invalid or unsupported image file. Only valid JPEG, PNG, or WEBP images are accepted. ({exc})"
        ) from exc

    storage = get_storage_backend()
    stored = storage.save(
        data=processed.content,
        folder=folder,
        filename=file_storage.filename,
        content_type=processed.mime_type,
    )
    return processed, stored


def read_private_file_bytes(storage_key: str) -> bytes:
    """Read raw bytes of a private file through the configured storage backend."""
    storage = get_storage_backend()
    try:
        return storage.read(storage_key)
    except FileNotFoundError as exc:
        raise NotFoundError("Requested image file could not be found in storage.") from exc
