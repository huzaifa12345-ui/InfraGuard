"""Secure private repair evidence storage for field maintenance workers.

Note: Intentionally does NOT apply the citizen damage-only relevance classifier
to before/after/progress repair evidence, because completed repairs should show
repaired infrastructure with no visible damage.
"""

from __future__ import annotations

import os
import uuid
from io import BytesIO
from pathlib import Path

from flask import current_app
from PIL import Image, UnidentifiedImageError

from app.extensions import db
from app.models.workflow import RepairEvidence
from app.services.image_verification import FORMAT_TO_MIME, ImageValidationError

VALID_EVIDENCE_TYPES = frozenset({"before", "after", "progress"})


def validate_and_store_repair_evidence(
    file_storage,
    complaint_id: int,
    assignment_id: int,
    worker_user_id: int,
    evidence_type: str = "after",
    caption: str | None = None,
) -> RepairEvidence:
    """Validate uploaded worker photo safely, strip EXIF, and store outside /static."""
    if evidence_type not in VALID_EVIDENCE_TYPES:
        raise ImageValidationError("Evidence type must be before, after, or progress.")

    if file_storage is None or not file_storage.filename:
        raise ImageValidationError("Please choose a photograph to upload.")

    raw_bytes = file_storage.read()
    max_bytes = int(current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024))
    max_pixels = int(current_app.config.get("IMAGE_MAX_DECODED_PIXELS", 25_000_000))

    if not raw_bytes:
        raise ImageValidationError("The uploaded file is empty.")
    if len(raw_bytes) > max_bytes:
        raise ImageValidationError("File exceeds the 10 MB maximum size limit.")

    Image.MAX_IMAGE_PIXELS = max_pixels

    try:
        with Image.open(BytesIO(raw_bytes)) as probe:
            probe.verify()

        with Image.open(BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in FORMAT_TO_MIME:
                raise ImageValidationError("Only JPG, PNG, and WebP photographs are accepted.")

            w, h = img.size
            if w < 64 or h < 64:
                raise ImageValidationError("Image resolution is too small (minimum 64x64 pixels).")
            if (w * h) > max_pixels:
                raise ImageValidationError("Image exceeds maximum allowed pixel dimensions.")

            img.load()

            mime_type, ext = FORMAT_TO_MIME[fmt]
            stored_filename = f"{evidence_type}_{uuid.uuid4().hex}.{ext}"
            evidence_dir = Path(current_app.config["EVIDENCE_UPLOAD_DIR"])
            evidence_dir.mkdir(parents=True, exist_ok=True)
            dest_path = evidence_dir / stored_filename

            clean_img = (
                img.convert("RGB")
                if fmt == "JPEG"
                else img.convert("RGBA" if img.mode == "RGBA" else "RGB")
            )
            save_kwargs = (
                {"quality": 85, "optimize": True}
                if fmt in ("JPEG", "WEBP")
                else {"optimize": True}
            )
            clean_img.save(dest_path, format=fmt, **save_kwargs)

    except ImageValidationError:
        raise
    except Image.DecompressionBombError as exc:
        raise ImageValidationError("Image rejected due to excessive pixel dimensions.") from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError("Corrupted or unsupported image file.") from exc

    stored_size = dest_path.stat().st_size

    record = RepairEvidence(
        complaint_id=complaint_id,
        assignment_id=assignment_id,
        uploaded_by_worker_id=worker_user_id,
        stored_filename=stored_filename,
        original_filename=os.path.basename(file_storage.filename)[:255],
        mime_type=mime_type,
        file_size_bytes=stored_size,
        evidence_type=evidence_type,
        caption=(caption or "").strip()[:255] or None,
        verification_status="pending",
    )
    db.session.add(record)
    db.session.commit()
    return record
