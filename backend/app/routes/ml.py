"""Machine Learning & Intelligent Suggestion API routes (/api/v1/ml/)."""

from __future__ import annotations

import json

from flask import Blueprint, current_app, request
from pydantic import BaseModel, Field

from app.middleware.auth import require_auth, require_roles
from app.ml.classifier_service import load_classifier_artifact, predict_complaint_category
from app.ml.train_classifier import EVAL_REPORT_PATH
from app.models.base import UserRole
from app.services.priority_service import suggest_complaint_priority
from app.utils.responses import success_response

ml_bp = Blueprint("ml", __name__, url_prefix="/api/v1/ml")


class ClassifyTextRequest(BaseModel):
    title: str = Field(default="", max_length=200)
    description: str = Field(min_length=3, max_length=4000)
    category: str = Field(default="other", max_length=50)
    issue_type: str = Field(default="other", max_length=50)


@ml_bp.post("/classify")
@require_auth
def classify_complaint_text():
    """Return real TF-IDF + Logistic Regression prediction and rule-based priority suggestion."""
    payload = ClassifyTextRequest.model_validate(request.get_json(silent=True) or {})
    combined_text = f"{payload.title.strip()} {payload.description.strip()}".strip()
    threshold = float(current_app.config.get("ML_CONFIDENCE_THRESHOLD", 0.60))

    classification = predict_complaint_category(combined_text, confidence_threshold=threshold)
    priority = suggest_complaint_priority(
        category=classification.get("predicted_category") or payload.category,
        issue_type=payload.issue_type,
        text=combined_text,
    )
    return success_response(
        data={
            "classification": classification,
            "priority_suggestion": priority,
        },
        message="ML classification and priority suggestion generated.",
    )


@ml_bp.get("/model-info")
@require_roles(UserRole.ADMIN)
def get_model_info():
    """Return loaded model version, availability, and measured evaluation report."""
    artifact = load_classifier_artifact()
    eval_report = None
    if EVAL_REPORT_PATH.exists():
        try:
            eval_report = json.loads(EVAL_REPORT_PATH.read_text(encoding="utf-8"))
        except Exception:
            eval_report = None

    return success_response(
        data={
            "available": artifact is not None,
            "model_version": artifact["model_version"] if artifact else "unavailable",
            "trained_at": artifact["trained_at"] if artifact else None,
            "confidence_threshold": float(current_app.config.get("ML_CONFIDENCE_THRESHOLD", 0.60)),
            "duplicate_thresholds": {
                "distance_meters": float(current_app.config.get("DUPLICATE_DISTANCE_METERS", 100.0)),
                "similarity_threshold": float(
                    current_app.config.get("DUPLICATE_SIMILARITY_THRESHOLD", 0.70)
                ),
                "window_days": int(current_app.config.get("DUPLICATE_WINDOW_DAYS", 30)),
            },
            "evaluation_report": eval_report,
        },
        message="ML model metadata retrieved.",
    )
