"""Storage backend factory based on application configuration."""

from __future__ import annotations

from flask import current_app

from app.storage.base import StorageBackend
from app.storage.local_storage import LocalStorageBackend
from app.storage.s3_storage import S3StorageBackend


def get_storage_backend() -> StorageBackend:
    """Return the configured storage backend (local for dev, S3 for production)."""
    backend_type = current_app.config.get("STORAGE_BACKEND", "local").lower()
    if backend_type == "s3":
        return S3StorageBackend(
            bucket_name=current_app.config.get("S3_BUCKET_NAME", ""),
            region=current_app.config.get("S3_REGION", ""),
            endpoint_url=current_app.config.get("S3_ENDPOINT_URL", ""),
            access_key_id=current_app.config.get("S3_ACCESS_KEY_ID", ""),
            secret_access_key=current_app.config.get("S3_SECRET_ACCESS_KEY", ""),
        )
    return LocalStorageBackend(root_dir=current_app.config["LOCAL_UPLOAD_FOLDER"])
