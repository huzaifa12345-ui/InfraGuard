r"""Train and evaluate the InfraGuard TF-IDF + Logistic Regression complaint classifier.

Usage:
    cd backend
    venv\Scripts\python.exe -m app.ml.train_classifier
"""

from __future__ import annotations

import csv
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from app.ml.logreg_estimator import SciPyLogisticRegression

try:
    from sklearn.linear_model import LogisticRegression as _SklearnLogReg
except ImportError:
    _SklearnLogReg = None

ML_DIR = Path(__file__).resolve().parent
DATASET_PATH = ML_DIR / "datasets" / "complaints_training_dataset.csv"
ARTIFACTS_DIR = ML_DIR / "artifacts"
MODEL_VERSION = "tfidf-logreg-v1.0"
MODEL_PATH = ARTIFACTS_DIR / "complaint_classifier_v1.joblib"
EVAL_REPORT_PATH = ARTIFACTS_DIR / "evaluation_report.json"


def load_dataset(path: Path = DATASET_PATH) -> tuple[list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            text = (row.get("text") or "").strip()
            category = (row.get("category") or "").strip()
            if text and category:
                texts.append(text)
                labels.append(category)
    return texts, labels


def train_and_evaluate() -> dict:
    texts, labels = load_dataset()
    X_train, X_test, y_train, y_test = train_test_split(
        texts,
        labels,
        test_size=0.20,
        random_state=42,
        stratify=labels,
    )

    clf = (
        _SklearnLogReg(max_iter=1000, C=2.0, random_state=42)
        if _SklearnLogReg is not None
        else SciPyLogisticRegression(C=2.0, max_iter=500)
    )
    solver_backend = "sklearn.linear_model.LogisticRegression" if _SklearnLogReg is not None else "SciPyLogisticRegression(L-BFGS-B)"

    pipeline = Pipeline(
        steps=[
            (
                "tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    stop_words="english",
                    ngram_range=(1, 2),
                    sublinear_tf=True,
                    min_df=1,
                ),
            ),
            ("classifier", clf),
        ]
    )

    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)

    classes = sorted(list(set(labels)))
    acc = float(accuracy_score(y_test, y_pred))
    report = classification_report(y_test, y_pred, labels=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_test, y_pred, labels=classes).tolist()

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    trained_at = datetime.now(timezone.utc).isoformat()

    artifact = {
        "pipeline": pipeline,
        "model_version": MODEL_VERSION,
        "classes": classes,
        "trained_at": trained_at,
        "dataset_size": len(texts),
        "train_size": len(X_train),
        "test_size": len(X_test),
    }
    joblib.dump(artifact, MODEL_PATH)

    evaluation = {
        "model_version": MODEL_VERSION,
        "solver_backend": solver_backend,
        "trained_at": trained_at,
        "dataset_path": str(DATASET_PATH.name),
        "dataset_size": len(texts),
        "train_size": len(X_train),
        "test_size": len(X_test),
        "test_split_ratio": 0.20,
        "random_state": 42,
        "classes": classes,
        "accuracy": round(acc, 4),
        "macro_f1": round(float(report["macro avg"]["f1-score"]), 4),
        "weighted_f1": round(float(report["weighted avg"]["f1-score"]), 4),
        "per_class": {
            cls: {
                "precision": round(float(report[cls]["precision"]), 4),
                "recall": round(float(report[cls]["recall"]), 4),
                "f1_score": round(float(report[cls]["f1-score"]), 4),
                "support": int(report[cls]["support"]),
            }
            for cls in classes
        },
        "confusion_matrix": {"labels": classes, "matrix": cm},
    }
    EVAL_REPORT_PATH.write_text(json.dumps(evaluation, indent=2), encoding="utf-8")
    return evaluation


if __name__ == "__main__":
    metrics = train_and_evaluate()
    print(f"Trained {metrics['model_version']} on {metrics['train_size']} samples (evaluated on {metrics['test_size']} held-out samples).")
    print(f"Test Accuracy: {metrics['accuracy']:.2%} | Macro F1: {metrics['macro_f1']:.4f}")
    print(f"Model saved to: {MODEL_PATH}")
    print(f"Report saved to: {EVAL_REPORT_PATH}")
