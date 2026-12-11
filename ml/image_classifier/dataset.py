"""Dataset validation, SHA-256 deduplication, and group-based splitting for image training."""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from ml.image_classifier.config import IMAGE_CLASSES, RANDOM_SEED

VALID_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


@dataclass(frozen=True)
class ImageSample:
    path: Path
    label_name: str
    label_idx: int
    sha256: str
    group_id: str


def _derive_group_id(path: Path) -> str:
    """Derive a leak-safe group identifier from filename stem (e.g., burst/frame prefix).

    Files named like 'street04_frame01.jpg' and 'street04_frame02.jpg' share
    group 'street04' so related shots stay in the same split.
    """
    stem = path.stem.lower()
    match = re.match(r"^([a-z0-9-]+?)(?:_frame|_img|_aug|_crop|_\d+|-?\d+)$", stem)
    return match.group(1) if match else stem


def scan_and_validate_dataset(data_dir: Path) -> tuple[list[ImageSample], dict]:
    """Scan class subdirectories, validate images, and remove exact SHA-256 duplicates."""
    if not data_dir.exists():
        raise FileNotFoundError(
            f"Dataset directory not found: {data_dir}. "
            "See docs/DATASET_SOURCES.md for licensed dataset preparation steps."
        )

    samples: list[ImageSample] = []
    seen_hashes: set[str] = set()
    corrupted_count = 0
    duplicate_count = 0
    class_counts: Counter[str] = Counter()

    for label_idx, class_name in enumerate(IMAGE_CLASSES):
        class_dir = data_dir / class_name
        if not class_dir.is_dir():
            continue

        for file_path in sorted(class_dir.rglob("*")):
            if not file_path.is_file() or file_path.suffix.lower() not in VALID_EXTENSIONS:
                continue

            try:
                raw = file_path.read_bytes()
                digest = hashlib.sha256(raw).hexdigest()
                if digest in seen_hashes:
                    duplicate_count += 1
                    continue

                with Image.open(file_path) as img:
                    img.verify()

                seen_hashes.add(digest)
                samples.append(
                    ImageSample(
                        path=file_path,
                        label_name=class_name,
                        label_idx=label_idx,
                        sha256=digest,
                        group_id=f"{label_idx}:{_derive_group_id(file_path)}",
                    )
                )
                class_counts[class_name] += 1
            except (UnidentifiedImageError, OSError, ValueError):
                corrupted_count += 1

    report = {
        "total_valid": len(samples),
        "duplicates_removed": duplicate_count,
        "corrupted_skipped": corrupted_count,
        "class_distribution": dict(class_counts),
    }
    return samples, report


def group_train_val_test_split(
    samples: list[ImageSample],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = RANDOM_SEED,
) -> tuple[list[ImageSample], list[ImageSample], list[ImageSample]]:
    """Split samples into train/val/test without splitting any group_id across sets."""
    from sklearn.model_selection import GroupShuffleSplit

    if len(samples) < 10:
        raise ValueError("At least 10 validated images are required to split train/val/test.")

    groups = [s.group_id for s in samples]
    indices = list(range(len(samples)))

    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_ratio, random_state=seed)
    train_val_idx, test_idx = next(gss_test.split(indices, groups=groups))

    tv_samples = [samples[i] for i in train_val_idx]
    tv_groups = [s.group_id for s in tv_samples]
    adj_val_ratio = val_ratio / max(1.0 - test_ratio, 0.01)

    gss_val = GroupShuffleSplit(n_splits=1, test_size=adj_val_ratio, random_state=seed + 1)
    tr_rel_idx, val_rel_idx = next(gss_val.split(range(len(tv_samples)), groups=tv_groups))

    train_samples = [tv_samples[i] for i in tr_rel_idx]
    val_samples = [tv_samples[i] for i in val_rel_idx]
    test_samples = [samples[i] for i in test_idx]
    return train_samples, val_samples, test_samples
