"""S3-compatible object storage adapter stub for production environments."""

from __future__ import annotations

import uuid
from werkzeug.utils import secure_filename

from app.storage.base import StorageBackend, StoredObject


class S3StorageBackend(StorageBackend):
    """Production object storage adapter (AWS S3 / Cloudflare R2 / MinIO)."""

    def __init__(
        self,
        bucket_name: str,
        region: str = "",
        endpoint_url: str = "",
        access_key_id: str = "",
        secret_access_key: str = "",
    ) -> None:
        if not bucket_name:
            raise RuntimeError("S3_BUCKET_NAME must be configured when STORAGE_BACKEND=s3.")
        self.bucket_name = bucket_name
        self.region = region
        self.endpoint_url = endpoint_url.rstrip("/")
        self._access_key_id = access_key_id
        self._secret_access_key = secret_access_key

    def _get_client(self):
        try:
            import boto3  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "boto3 is required when STORAGE_BACKEND=s3. Install boto3 in production."
            ) from exc

        return boto3.client(
            "s3",
            region_name=self.region or None,
            endpoint_url=self.endpoint_url or None,
            aws_access_key_id=self._access_key_id or None,
            aws_secret_access_key=self._secret_access_key or None,
        )

    def save(self, data: bytes, folder: str, filename: str, content_type: str) -> StoredObject:
        safe_folder = secure_filename(folder) or "misc"
        safe_name = secure_filename(filename) or "file.bin"
        storage_key = f"{safe_folder}/{uuid.uuid4().hex}_{safe_name}"

        client = self._get_client()
        client.put_object(
            Bucket=self.bucket_name,
            Key=storage_key,
            Body=data,
            ContentType=content_type,
        )

        if self.endpoint_url:
            file_url = f"{self.endpoint_url}/{self.bucket_name}/{storage_key}"
        else:
            file_url = f"https://{self.bucket_name}.s3.{self.region}.amazonaws.com/{storage_key}"

        return StoredObject(
            storage_key=storage_key,
            file_url=file_url,
            file_size_bytes=len(data),
        )

    def delete(self, storage_key: str) -> bool:
        client = self._get_client()
        client.delete_object(Bucket=self.bucket_name, Key=storage_key)
        return True

    def exists(self, storage_key: str) -> bool:
        client = self._get_client()
        try:
            client.head_object(Bucket=self.bucket_name, Key=storage_key)
            return True
        except Exception:
            return False

    def read(self, storage_key: str) -> bytes:
        client = self._get_client()
        response = client.get_object(Bucket=self.bucket_name, Key=storage_key)
        return response["Body"].read()
