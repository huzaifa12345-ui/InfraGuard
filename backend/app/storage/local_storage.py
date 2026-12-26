"""Local filesystem storage backend for development."""

from __future__ import annotations

import uuid
from pathlib import Path

from werkzeug.utils import secure_filename

from app.storage.base import StorageBackend, StoredObject


class LocalStorageBackend(StorageBackend):
    """Stores uploaded files under the configured local upload root."""

    def __init__(self, root_dir: str, public_prefix: str = "/uploads") -> None:
        self.root = Path(root_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.public_prefix = public_prefix.rstrip("/")

    def _safe_path(self, storage_key: str) -> Path:
        target = (self.root / storage_key).resolve()
        if not str(target).startswith(str(self.root)):
            raise ValueError("Invalid storage key outside upload root.")
        return target

    def save(self, data: bytes, folder: str, filename: str, content_type: str) -> StoredObject:
        safe_folder = secure_filename(folder) or "misc"
        safe_name = secure_filename(filename) or "file.bin"
        unique_name = f"{uuid.uuid4().hex}_{safe_name}"
        storage_key = f"{safe_folder}/{unique_name}"

        destination = self._safe_path(storage_key)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)

        return StoredObject(
            storage_key=storage_key,
            file_url=f"{self.public_prefix}/{storage_key}",
            file_size_bytes=len(data),
        )

    def delete(self, storage_key: str) -> bool:
        target = self._safe_path(storage_key)
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False

    def exists(self, storage_key: str) -> bool:
        return self._safe_path(storage_key).exists()

    def read(self, storage_key: str) -> bytes:
        target = self._safe_path(storage_key)
        if not target.exists() or not target.is_file():
            raise FileNotFoundError(f"Stored file '{storage_key}' not found.")
        return target.read_bytes()
