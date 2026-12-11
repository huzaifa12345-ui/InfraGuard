"""Train and evaluate InfraGuard's TF-IDF + Logistic Regression text classifier.

Usage:
    .venv\\Scripts\\python.exe ml\\text_classifier\\train.py
"""

from __future__ import annotations

import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

DEFAULT_DATASET_PATH = ROOT_DIR / "ml" / "datasets" / "text_classification_dataset.csv"
DEFAULT_MODEL_PATH = ROOT_DIR / "ml" / "trained_models" / "text_classifier.joblib"
DEFAULT_METRICS_PATH = ROOT_DIR / "ml" / "trained_models" / "text_classifier_metrics.json"
TEXT_CLASSES = ("Road", "Drainage", "Other / Uncertain")


def load_text_dataset(csv_path: Path) -> tuple[list[str], list[str]]:
    texts, labels = [], []
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            txt = (row.get("text") or "").strip()
            lbl = (row.get("label") or "").strip()
            if txt and lbl in TEXT_CLASSES:
                texts.append(txt)
                labels.append(lbl)
    return texts, labels


def train_text_classifier(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    model_path: Path = DEFAULT_MODEL_PATH,
    metrics_path: Path = DEFAULT_METRICS_PATH,
) -> dict:
    import joblib
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import (
        accuracy_score,
        classification_report,
        confusion_matrix,
        f1_score,
        precision_score,
        recall_score,
    )
    from sklearn.model_selection import train_test_split
    from sklearn.pipeline import Pipeline

    texts, labels = load_text_dataset(dataset_path)
    if len(texts) < 30:
        raise ValueError("Dataset must contain at least 30 labeled examples.")

    x_train, x_temp, y_train, y_temp = train_test_split(
        texts, labels, test_size=0.34, stratify=labels, random_state=42
    )
    x_val, x_test, y_val, y_test = train_test_split(
        x_temp, y_temp, test_size=0.50, stratify=y_temp, random_state=42
    )

    pipeline = Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    lowercase=True,
                    sublinear_tf=True,
                    min_df=1,
                    max_features=3000,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    C=2.0,
                    max_iter=1000,
                    class_weight="balanced",
                    random_state=42,
                ),
            ),
        ]
    )
    pipeline.fit(x_train, y_train)

    val_pred = pipeline.predict(x_val)
    test_pred = pipeline.predict(x_test)

    val_metrics = {
        "accuracy": round(float(accuracy_score(y_val, val_pred)), 4),
        "macro_precision": round(float(precision_score(y_val, val_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_val, val_pred, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_val, val_pred, average="macro", zero_division=0)), 4),
    }

    test_metrics = {
        "accuracy": round(float(accuracy_score(y_test, test_pred)), 4),
        "macro_precision": round(float(precision_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "per_class": classification_report(
            y_test, test_pred, labels=list(TEXT_CLASSES), output_dict=True, zero_division=0
        ),
        "confusion_matrix": confusion_matrix(y_test, test_pred, labels=list(TEXT_CLASSES)).tolist(),
    }

    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "pipeline": pipeline,
            "classes": list(pipeline.classes_),
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "model_version": "tfidf-logreg-v1",
        },
        model_path,
    )

    report = {
        "model": "TF-IDF + Logistic Regression (Scikit-learn Pipeline)",
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_path": str(dataset_path.relative_to(ROOT_DIR)),
        "total_examples": len(texts),
        "split_sizes": {"train": len(x_train), "val": len(x_val), "test": len(x_test)},
        "classes": list(TEXT_CLASSES),
        "validation_metrics": val_metrics,
        "test_metrics": test_metrics,
    }
    metrics_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    result = train_text_classifier()
    print("Validation Metrics:", json.dumps(result["validation_metrics"]))
    print("Test Metrics:", json.dumps({k: v for k, v in result["test_metrics"].items() if k != "per_class"}))
    print(f"Saved model artifact to {DEFAULT_MODEL_PATH}")
