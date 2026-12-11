"""Reproducible CPU-compatible MobileNetV3-Small transfer learning training script.

Usage:
    .venv\\Scripts\\python.exe ml\\image_classifier\\train.py --data-dir ml\\datasets\\image_relevance
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.image_classifier.config import (  # noqa: E402
    DEFAULT_METRICS_PATH,
    DEFAULT_MODEL_PATH,
    IMAGE_CLASSES,
    IMAGE_SIZE,
    IMAGENET_MEAN,
    IMAGENET_STD,
    RANDOM_SEED,
    RELEVANT_CLASSES,
)
from ml.image_classifier.dataset import (  # noqa: E402
    ImageSample,
    group_train_val_test_split,
    scan_and_validate_dataset,
)


def _seed_everything(seed: int) -> None:
    import numpy as np
    import torch

    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def _evaluate_predictions(y_true: list[int], y_pred: list[int]) -> dict:
    from sklearn.metrics import (
        accuracy_score,
        classification_report,
        confusion_matrix,
        f1_score,
        precision_score,
        recall_score,
    )

    labels = list(range(len(IMAGE_CLASSES)))
    relevant_indices = {i for i, name in enumerate(IMAGE_CLASSES) if name in RELEVANT_CLASSES}

    bin_true = [1 if y in relevant_indices else 0 for y in y_true]
    bin_pred = [1 if y in relevant_indices else 0 for y in y_pred]

    false_accepts = sum(1 for t, p in zip(bin_true, bin_pred) if t == 0 and p == 1)
    false_rejects = sum(1 for t, p in zip(bin_true, bin_pred) if t == 1 and p == 0)

    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_precision": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "per_class": classification_report(
            y_true, y_pred, labels=labels, target_names=list(IMAGE_CLASSES), output_dict=True, zero_division=0
        ),
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=labels).tolist(),
        "relevant_vs_irrelevant": {
            "binary_accuracy": round(float(accuracy_score(bin_true, bin_pred)), 4),
            "binary_f1": round(float(f1_score(bin_true, bin_pred, zero_division=0)), 4),
            "false_accepts_irrelevant_as_relevant": false_accepts,
            "false_rejects_relevant_as_irrelevant": false_rejects,
        },
    }


def train_model(
    data_dir: Path,
    output_model: Path = DEFAULT_MODEL_PATH,
    output_metrics: Path = DEFAULT_METRICS_PATH,
    epochs: int = 12,
    batch_size: int = 16,
    lr: float = 1e-3,
    patience: int = 3,
    seed: int = RANDOM_SEED,
) -> dict:
    """Train MobileNetV3-Small with transfer learning, class balancing, and early stopping."""
    import torch
    import torch.nn as nn
    from PIL import Image
    from torch.utils.data import DataLoader, Dataset
    from torchvision import models, transforms

    _seed_everything(seed)
    samples, scan_report = scan_and_validate_dataset(data_dir)
    train_s, val_s, test_s = group_train_val_test_split(samples, seed=seed)

    train_tf = transforms.Compose(
        [
            transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.8, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.15),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )

    class _FolderListDataset(Dataset):
        def __init__(self, items: list[ImageSample], transform):
            self.items = items
            self.transform = transform

        def __len__(self) -> int:
            return len(self.items)

        def __getitem__(self, idx: int):
            sample = self.items[idx]
            with Image.open(sample.path) as img:
                tensor = self.transform(img.convert("RGB"))
            return tensor, sample.label_idx

    train_loader = DataLoader(_FolderListDataset(train_s, train_tf), batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(_FolderListDataset(val_s, eval_tf), batch_size=batch_size, shuffle=False)
    test_loader = DataLoader(_FolderListDataset(test_s, eval_tf), batch_size=batch_size, shuffle=False)

    device = torch.device("cpu")
    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    for param in model.features.parameters():
        param.requires_grad = False
    in_features = model.classifier[-1].in_features
    model.classifier[-1] = nn.Linear(in_features, len(IMAGE_CLASSES))
    model.to(device)

    # Class balancing weights inversely proportional to class frequency
    counts = Counter(s.label_idx for s in train_s)
    total_train = max(len(train_s), 1)
    weights = [
        total_train / (len(IMAGE_CLASSES) * max(counts.get(i, 1), 1))
        for i in range(len(IMAGE_CLASSES))
    ]
    criterion = nn.CrossEntropyLoss(weight=torch.tensor(weights, dtype=torch.float32, device=device))
    optimizer = torch.optim.AdamW(model.classifier.parameters(), lr=lr, weight_decay=1e-4)

    best_val_f1 = -1.0
    best_state = None
    no_improve = 0

    for epoch in range(1, epochs + 1):
        model.train()
        for x_batch, y_batch in train_loader:
            x_batch, y_batch = x_batch.to(device), y_batch.to(device)
            optimizer.zero_grad()
            loss = criterion(model(x_batch), y_batch)
            loss.backward()
            optimizer.step()

        model.eval()
        val_true, val_pred = [], []
        with torch.no_grad():
            for x_batch, y_batch in val_loader:
                logits = model(x_batch.to(device))
                preds = logits.argmax(dim=1).cpu().tolist()
                val_true.extend(y_batch.tolist())
                val_pred.extend(preds)

        val_metrics = _evaluate_predictions(val_true, val_pred)
        if val_metrics["macro_f1"] > best_val_f1:
            best_val_f1 = val_metrics["macro_f1"]
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
            no_improve = 0
        else:
            no_improve += 1
            if no_improve >= patience:
                break

    if best_state is not None:
        model.load_state_dict(best_state)

    model.eval()
    test_true, test_pred = [], []
    with torch.no_grad():
        for x_batch, y_batch in test_loader:
            logits = model(x_batch.to(device))
            test_true.extend(y_batch.tolist())
            test_pred.extend(logits.argmax(dim=1).cpu().tolist())

    test_metrics = _evaluate_predictions(test_true, test_pred)

    output_model.parent.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "architecture": "mobilenet_v3_small",
            "classes": list(IMAGE_CLASSES),
            "image_size": IMAGE_SIZE,
            "state_dict": model.state_dict(),
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "seed": seed,
            "val_macro_f1": best_val_f1,
        },
        output_model,
    )

    full_report = {
        "architecture": "MobileNetV3-Small (Transfer Learning)",
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_scan": scan_report,
        "split_sizes": {"train": len(train_s), "val": len(val_s), "test": len(test_s)},
        "best_val_macro_f1": best_val_f1,
        "test_metrics": test_metrics,
    }
    output_metrics.write_text(json.dumps(full_report, indent=2), encoding="utf-8")
    return full_report


def main() -> None:
    parser = argparse.ArgumentParser(description="Train InfraGuard MobileNetV3-Small image relevance model.")
    parser.add_argument("--data-dir", type=Path, required=True, help="Directory with 5 class subfolders.")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--patience", type=int, default=3)
    args = parser.parse_args()

    report = train_model(
        data_dir=args.data_dir,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        patience=args.patience,
    )
    print(json.dumps(report["test_metrics"]["relevant_vs_irrelevant"], indent=2))
    print(f"Saved trained checkpoint to {DEFAULT_MODEL_PATH}")


if __name__ == "__main__":
    main()
