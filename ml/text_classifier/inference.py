"""Inference service for InfraGuard's TF-IDF + Logistic Regression text classifier."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from ml.text_classifier.train import DEFAULT_MODEL_PATH


@dataclass
class TextClassificationResult:
    category: str  # 'Road' | 'Drainage' | 'Other / Uncertain'
    confidence: float
    probabilities: dict[str, float]
    model_available: bool
    model_version: str


class ComplaintTextClassifier:
    """Lazy-loading Joblib inference wrapper for complaint description classification."""

    def __init__(self, model_path: Path | None = None):
        self.model_path = Path(model_path) if model_path else DEFAULT_MODEL_PATH
        self._bundle = None
        self._load_attempted = False

    def _try_load(self) -> bool:
        if self._bundle is not None:
            return True
        if self._load_attempted:
            return False
        self._load_attempted = True

        if not self.model_path.is_file():
            return False
        try:
            import joblib

            self._bundle = joblib.load(self.model_path)
            return True
        except Exception:
            return False

    def predict(self, text: str, min_confidence: float = 0.55) -> TextClassificationResult:
        clean_text = (text or "").strip()
        if not clean_text or not self._try_load():
            return TextClassificationResult(
                category="Other / Uncertain",
                confidence=0.0,
                probabilities={},
                model_available=self._bundle is not None,
                model_version="unavailable",
            )

        pipeline = self._bundle["pipeline"]
        classes = list(pipeline.classes_)
        probs = pipeline.predict_proba([clean_text])[0]
        prob_map = {cls: round(float(p), 4) for cls, p in zip(classes, probs)}

        best_cls = max(prob_map, key=prob_map.get)
        best_conf = prob_map[best_cls]

        if best_conf < min_confidence:
            return TextClassificationResult(
                category="Other / Uncertain",
                confidence=best_conf,
                probabilities=prob_map,
                model_available=True,
                model_version=self._bundle.get("model_version", "tfidf-logreg-v1"),
            )

        return TextClassificationResult(
            category=best_cls,
            confidence=best_conf,
            probabilities=prob_map,
            model_available=True,
            model_version=self._bundle.get("model_version", "tfidf-logreg-v1"),
        )
