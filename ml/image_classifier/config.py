"""Configuration and canonical taxonomy for InfraGuard image relevance classification."""

from __future__ import annotations

from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_MODEL_PATH = ROOT_DIR / "ml" / "trained_models" / "image_relevance_mobilenetv3.pt"
DEFAULT_METRICS_PATH = ROOT_DIR / "ml" / "trained_models" / "image_classifier_metrics.json"

IMAGE_CLASSES: tuple[str, ...] = (
    "Road Damage",
    "Drainage Problem",
    "Waterlogging",
    "No Visible Infrastructure Issue",
    "Irrelevant Image",
)

RELEVANT_CLASSES: frozenset[str] = frozenset(
    {"Road Damage", "Drainage Problem", "Waterlogging"}
)

IRRELEVANT_CLASSES: frozenset[str] = frozenset(
    {"No Visible Infrastructure Issue", "Irrelevant Image"}
)

CLASS_TO_WIZARD_SUGGESTION: dict[str, tuple[str, str]] = {
    "Road Damage": ("Road", "Pothole"),
    "Drainage Problem": ("Drainage", "Blocked drain"),
    "Waterlogging": ("Drainage", "Waterlogging"),
}

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)
IMAGE_SIZE = 224
RANDOM_SEED = 42

AUTHENTICITY_DISCLAIMER = (
    "Automated image relevance analysis estimates visual relevance only and does not "
    "establish the authenticity, geographic location, or capture date of a photograph."
)
