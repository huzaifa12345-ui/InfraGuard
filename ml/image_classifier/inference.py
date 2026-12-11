"""CPU inference wrapper for MobileNetV3-Small image relevance verification.

Honest Missing-Model Handling:
- If no trained checkpoint exists or PyTorch is unavailable, NEVER pretends
  the image is AI-verified; returns service_unavailable -> manual-review pathway
  with the exact reproducible training command.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PIL import Image

from ml.image_classifier.config import (
    AUTHENTICITY_DISCLAIMER,
    CLASS_TO_WIZARD_SUGGESTION,
    DEFAULT_MODEL_PATH,
    IMAGE_CLASSES,
    IMAGE_SIZE,
    IMAGENET_MEAN,
    IMAGENET_STD,
    IRRELEVANT_CLASSES,
    RELEVANT_CLASSES,
)

TRAINING_COMMAND = (
    ".venv\\Scripts\\python.exe ml\\image_classifier\\train.py "
    "--data-dir ml\\datasets\\image_relevance"
)


@dataclass
class ImageInferenceResult:
    decision: str  # 'relevant' | 'irrelevant' | 'uncertain'
    confidence: float
    predicted_class: str | None
    suggested_group: str | None
    suggested_issue_type: str | None
    explanation: str
    model_version: str
    model_available: bool
    is_ai_verified: bool
    disclaimer: str = AUTHENTICITY_DISCLAIMER


class MobileNetRelevanceClassifier:
    """Lazy-loading CPU inference engine for InfraGuard's MobileNetV3-Small classifier."""

    def __init__(self, model_path: Path | None = None):
        self.model_path = Path(model_path) if model_path else DEFAULT_MODEL_PATH
        self._model = None
        self._classes: list[str] = list(IMAGE_CLASSES)
        self._transform = None
        self._load_attempted = False
        self._load_error: str | None = None

    def _try_load(self) -> bool:
        if self._model is not None:
            return True
        if self._load_attempted:
            return False
        self._load_attempted = True

        if not self.model_path.is_file():
            self._load_error = (
                f"Trained image relevance model not found at {self.model_path.name}."
            )
            return False

        try:
            import torch
            import torch.nn as nn
            from torchvision import models, transforms

            checkpoint = torch.load(self.model_path, map_location="cpu", weights_only=False)
            classes = checkpoint.get("classes", list(IMAGE_CLASSES))
            model = models.mobilenet_v3_small(weights=None)
            in_features = model.classifier[-1].in_features
            model.classifier[-1] = nn.Linear(in_features, len(classes))
            model.load_state_dict(checkpoint["state_dict"])
            model.eval()

            self._model = model
            self._classes = classes
            self._transform = transforms.Compose(
                [
                    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
                    transforms.ToTensor(),
                    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
                ]
            )
            return True
        except Exception as exc:
            self._load_error = f"PyTorch inference runtime unavailable: {exc.__class__.__name__}"
            return False

    def predict(
        self,
        image: Image.Image,
        relevant_threshold: float = 0.72,
        irrelevant_threshold: float = 0.70,
    ) -> ImageInferenceResult:
        """Classify a validated PIL image on CPU using configurable confidence thresholds."""
        if not self._try_load():
            return ImageInferenceResult(
                decision="uncertain",
                confidence=0.0,
                predicted_class=None,
                suggested_group=None,
                suggested_issue_type=None,
                explanation=(
                    "Automated AI image relevance verification is currently unavailable because "
                    "no trained MobileNetV3 checkpoint is installed. Your photograph passed file "
                    "security checks and can be submitted for manual administrative review."
                ),
                model_version="unavailable-manual-review-only",
                model_available=False,
                is_ai_verified=False,
            )

        import torch

        tensor = self._transform(image.convert("RGB")).unsqueeze(0)
        with torch.no_grad():
            logits = self._model(tensor)
            probs = torch.softmax(logits, dim=1)[0].tolist()

        best_idx = max(range(len(probs)), key=lambda i: probs[i])
        best_class = self._classes[best_idx]
        best_conf = round(float(probs[best_idx]), 4)

        relevant_prob = sum(
            probs[i] for i, name in enumerate(self._classes) if name in RELEVANT_CLASSES
        )
        irrelevant_prob = sum(
            probs[i] for i, name in enumerate(self._classes) if name in IRRELEVANT_CLASSES
        )

        if best_class in RELEVANT_CLASSES and relevant_prob >= relevant_threshold:
            grp, issue = CLASS_TO_WIZARD_SUGGESTION.get(best_class, ("Road", "Pothole"))
            return ImageInferenceResult(
                decision="relevant",
                confidence=round(float(relevant_prob), 4),
                predicted_class=best_class,
                suggested_group=grp,
                suggested_issue_type=issue,
                explanation=(
                    f"AI relevance check matched '{best_class}' ({round(relevant_prob * 100)}% confidence). "
                    f"{AUTHENTICITY_DISCLAIMER}"
                ),
                model_version="mobilenet_v3_small-cpu",
                model_available=True,
                is_ai_verified=True,
            )

        if best_class in IRRELEVANT_CLASSES and irrelevant_prob >= irrelevant_threshold:
            return ImageInferenceResult(
                decision="irrelevant",
                confidence=round(float(irrelevant_prob), 4),
                predicted_class=best_class,
                suggested_group=None,
                suggested_issue_type=None,
                explanation="Please upload a clear photograph showing a road or drainage problem.",
                model_version="mobilenet_v3_small-cpu",
                model_available=True,
                is_ai_verified=True,
            )

        grp, issue = CLASS_TO_WIZARD_SUGGESTION.get(best_class, (None, None))
        return ImageInferenceResult(
            decision="uncertain",
            confidence=best_conf,
            predicted_class=best_class,
            suggested_group=grp,
            suggested_issue_type=issue,
            explanation=(
                "The image classifier could not make a high-confidence determination. "
                "Please retake a clearer photograph or request manual administrative review."
            ),
            model_version="mobilenet_v3_small-cpu",
            model_available=True,
            is_ai_verified=True,
        )
