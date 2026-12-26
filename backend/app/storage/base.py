"""Object storage abstraction for local development and production cloud uploads."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class StoredObject:
    storage_key: str
    file_url: str
    file_size_bytes: int


class StorageBackend(ABC):
    """Interface implemented by local filesystem and cloud object storage providers."""

    @abstractmethod
    def save(self, data: bytes, folder: str, filename: str, content_type: str) -> StoredObject:
        """Persist bytes and return storage metadata."""

    @abstractmethod
    def delete(self, storage_key: str) -> bool:
        """Delete a stored object by key."""

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """Return whether a stored object exists."""

    @abstractmethod
    def read(self, storage_key: str) -> bytes:
        """Read and return raw bytes of a stored private object."""
