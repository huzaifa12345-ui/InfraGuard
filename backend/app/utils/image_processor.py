"""Pillow-based image validation, metadata extraction, and hashing utilities."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps


@dataclass(frozen=True)
class ProcessedImage:
    content: bytes
    mime_type: str
    width: int
    height: int
    file_size_bytes: int
    sha256_hash: str


ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def process_uploaded_image(raw_bytes: bytes, max_dimension: int = 1920) -> ProcessedImage:
    """Validate, orient, optionally downscale, and hash an uploaded image."""
    with Image.open(BytesIO(raw_bytes)) as img:
        fmt = (img.format or "").upper()
        if fmt not in ALLOWED_FORMATS:
            raise ValueError(f"Unsupported image format '{fmt}'. Allowed: {', '.join(ALLOWED_FORMATS)}.")

        normalized = ImageOps.exif_transpose(img)
        if normalized.width > max_dimension or normalized.height > max_dimension:
            normalized.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

        output = BytesIO()
        save_kwargs = {"quality": 85, "optimize": True} if fmt in {"JPEG", "WEBP"} else {"optimize": True}
        if fmt == "JPEG" and normalized.mode not in ("RGB", "L"):
            normalized = normalized.convert("RGB")
        normalized.save(output, format=fmt, **save_kwargs)
        processed_bytes = output.getvalue()

        return ProcessedImage(
            content=processed_bytes,
            mime_type=ALLOWED_FORMATS[fmt],
            width=normalized.width,
            height=normalized.height,
            file_size_bytes=len(processed_bytes),
            sha256_hash=hashlib.sha256(processed_bytes).hexdigest(),
        )
