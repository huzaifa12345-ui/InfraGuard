r"""Standalone evaluation script for the saved InfraGuard complaint classifier.

Usage:
    cd backend
    venv\Scripts\python.exe -m app.ml.evaluate_classifier
"""

from __future__ import annotations

import json

import joblib
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

from app.ml.train_classifier import DATASET_PATH, MODEL_PATH, load_dataset


def evaluate_saved_model() -> dict:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Model artifact not found at {MODEL_PATH}. Run `python -m app.ml.train_classifier` first."
        )

    artifact = joblib.load(MODEL_PATH)
    pipeline = artifact["pipeline"]
    texts, labels = load_dataset(DATASET_PATH)

    _, X_test, _, y_test = train_test_split(
        texts,
        labels,
        test_size=0.20,
        random_state=42,
        stratify=labels,
    )
    y_pred = pipeline.predict(X_test)
    classes = artifact["classes"]
    acc = float(accuracy_score(y_test, y_pred))
    report = classification_report(y_test, y_pred, labels=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_test, y_pred, labels=classes).tolist()

    return {
        "model_version": artifact["model_version"],
        "test_samples": len(X_test),
        "accuracy": round(acc, 4),
        "macro_f1": round(float(report["macro avg"]["f1-score"]), 4),
        "confusion_matrix": {"labels": classes, "matrix": cm},
    }


if __name__ == "__main__":
    result = evaluate_saved_model()
    print(json.dumps(result, indent=2))
