"""Secure server-side image processing and PyTorch MobileNetV3 relevance verification.

Security protections:
- Verifies actual file bytes via Pillow (rejects spoofed extensions / corrupted files)
- Protects against decompression bombs via Image.MAX_IMAGE_PIXELS & pixel-count checks
- Strips EXIF metadata by safely re-encoding into randomized filenames outside /static
- Connects to MobileNetRelevanceClassifier; if no trained model is installed,
  honestly returns service_unavailable -> manual-review pathway (never fakes AI verification)
"""

from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path

from flask import current_app
from PIL import Image, UnidentifiedImageError

from app.extensions import db
from app.models.complaint import ComplaintPhotograph, ImageVerificationResult
from ml.image_classifier.config import AUTHENTICITY_DISCLAIMER
from ml.image_classifier.inference import (
    TRAINING_COMMAND,
    ImageInferenceResult,
    MobileNetRelevanceClassifier,
)

IRRELEVANT_ERROR_MESSAGE = (
    "Please upload a clear photograph showing a road or drainage problem."
)

FORMAT_TO_MIME = {
    "JPEG": ("image/jpeg", "jpg"),
    "PNG": ("image/png", "png"),
    "WEBP": ("image/webp", "webp"),
}

_CLASSIFIER_CACHE: dict[str, MobileNetRelevanceClassifier] = {}


class ImageValidationError(ValueError):
    """Raised when an uploaded file fails security, format, or pixel-limit checks."""


def _get_image_classifier() -> MobileNetRelevanceClassifier:
    model_path = str(current_app.config.get("IMAGE_MODEL_PATH", ""))
    if model_path not in _CLASSIFIER_CACHE:
        _CLASSIFIER_CACHE[model_path] = MobileNetRelevanceClassifier(model_path or None)
    return _CLASSIFIER_CACHE[model_path]


def validate_and_store_complaint_photo(
    file_storage,
    user_id: int,
    is_primary: bool = True,
    classifier: MobileNetRelevanceClassifier | None = None,
) -> tuple[ComplaintPhotograph, ImageVerificationResult, ImageInferenceResult]:
    """Validate uploaded image safely, strip EXIF, store privately, and run ML verification."""
    if file_storage is None or not file_storage.filename:
        raise ImageValidationError("Please choose an image file to upload.")

    raw_bytes = file_storage.read()
    max_bytes = int(current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024))
    max_pixels = int(current_app.config.get("IMAGE_MAX_DECODED_PIXELS", 25_000_000))

    if not raw_bytes:
        raise ImageValidationError("The uploaded file is empty.")
    if len(raw_bytes) > max_bytes:
        raise ImageValidationError("File exceeds the 10 MB maximum size limit.")

    # Decompression bomb protection before decoding
    Image.MAX_IMAGE_PIXELS = max_pixels

    try:
        with Image.open(BytesIO(raw_bytes)) as probe:
            probe.verify()

        with Image.open(BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in FORMAT_TO_MIME:
                raise ImageValidationError("Only JPG, PNG, and WebP photographs are accepted.")

            width_px, height_px = img.size
            if width_px < 64 or height_px < 64:
                raise ImageValidationError(
                    "Image resolution is too small (minimum 64x64 pixels)."
                )
            if (width_px * height_px) > max_pixels:
                raise ImageValidationError(
                    "Image dimensions exceed the maximum allowed pixel limit."
                )

            img.load()  # Force full decode to catch truncated/corrupted payloads

            clf = classifier or _get_image_classifier()
            inference = clf.predict(
                img,
                relevant_threshold=float(
                    current_app.config.get("IMAGE_RELEVANT_THRESHOLD", 0.72)
                ),
                irrelevant_threshold=float(
                    current_app.config.get("IMAGE_IRRELEVANT_THRESHOLD", 0.70)
                ),
            )

            mime_type, ext = FORMAT_TO_MIME[fmt]
            stored_filename = f"{uuid.uuid4().hex}.{ext}"
            upload_dir = Path(current_app.config["COMPLAINT_UPLOAD_DIR"])
            upload_dir.mkdir(parents=True, exist_ok=True)
            dest_path = upload_dir / stored_filename

            # Re-encode cleanly from pixel data to strip all EXIF / embedded metadata
            clean_img = img.convert("RGB") if fmt == "JPEG" else img.convert("RGBA" if img.mode == "RGBA" else "RGB")
            save_kwargs = (
                {"quality": 88, "optimize": True}
                if fmt in ("JPEG", "WEBP")
                else {"optimize": True}
            )
            clean_img.save(dest_path, format=fmt, **save_kwargs)

    except ImageValidationError:
        raise
    except Image.DecompressionBombError as exc:
        raise ImageValidationError(
            "Image rejected due to excessive decoded pixel dimensions."
        ) from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(
            "The uploaded file is corrupted or not a valid JPG, PNG, or WebP image."
        ) from exc

    stored_bytes = dest_path.read_bytes()
    sha256_hash = hashlib.sha256(stored_bytes).hexdigest()

    photo = ComplaintPhotograph(
        complaint_id=None,
        uploaded_by_id=user_id,
        stored_filename=stored_filename,
        original_filename=os.path.basename(file_storage.filename)[:255],
        mime_type=mime_type,
        file_size_bytes=len(stored_bytes),
        width_px=width_px,
        height_px=height_px,
        sha256_hash=sha256_hash,
        is_primary=is_primary,
    )
    db.session.add(photo)
    db.session.flush()

    verification = ImageVerificationResult(
        photograph_id=photo.id,
        model_version=inference.model_version,
        decision=inference.decision,
        confidence_score=inference.confidence,
        predicted_label=inference.predicted_class,
        explanation=inference.explanation[:255],
    )
    db.session.add(verification)
    db.session.commit()

    return photo, verification, inference


def cleanup_abandoned_uploads(max_age_hours: int = 24) -> int:
    """Remove unattached draft photographs older than max_age_hours from DB and disk."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)
    stale_photos = (
        ComplaintPhotograph.query.filter(
            ComplaintPhotograph.complaint_id.is_(None),
            ComplaintPhotograph.uploaded_at < cutoff,
        ).all()
    )
    upload_dir = Path(current_app.config["COMPLAINT_UPLOAD_DIR"])
    removed = 0
    for photo in stale_photos:
        file_path = upload_dir / photo.stored_filename
        try:
            file_path.unlink(missing_ok=True)
        except OSError:
            pass
        db.session.delete(photo)
        removed += 1
    if removed:
        db.session.commit()
    return removed


__all__ = [
    "AUTHENTICITY_DISCLAIMER",
    "IRRELEVANT_ERROR_MESSAGE",
    "TRAINING_COMMAND",
    "ImageValidationError",
    "validate_and_store_complaint_photo",
    "cleanup_abandoned_uploads",
]
