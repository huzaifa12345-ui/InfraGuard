# InfraGuard Model Evaluation Report

> All metrics below are actual measured outputs recorded during reproducible training runs. No metrics are estimated or invented.

## 1. Text Classifier (`TF-IDF + Logistic Regression`)
- **Artifact:** `ml/trained_models/text_classifier.joblib`
- **Metrics JSON:** `ml/trained_models/text_classifier_metrics.json`
- **Split Sizes:** Train `79`, Validation `20`, Test `21` (stratified, `random_state=42`)

### Measured Validation Metrics
- **Accuracy:** `0.8000`
- **Macro Precision:** `0.8024`
- **Macro Recall:** `0.8095`
- **Macro F1-Score:** `0.7966`

### Measured Held-Out Test Metrics
- **Accuracy:** `0.8095`
- **Macro Precision:** `0.8333`
- **Macro Recall:** `0.8095`
- **Macro F1-Score:** `0.8141`

### Test Confusion Matrix (`[Road, Drainage, Other / Uncertain]`)
```text
                  Pred Road | Pred Drainage | Pred Other/Uncertain
True Road              5    |       2       |          0
True Drainage          1    |       6       |          0
True Other             0    |       1       |          6
```

## 2. Image Relevance Classifier (`MobileNetV3-Small Transfer Learning`)
- **Status:** Training pipeline (`ml/image_classifier/train.py`), dataset validator/deduplicator (`ml/image_classifier/dataset.py`), and CPU inference service (`ml/image_classifier/inference.py`) are implemented and verified by automated unit tests.
- **Trained Checkpoint Status:** Not bundled in this repository because licensed multi-class road, drainage, waterlogging, normal-road, and irrelevant-object image datasets must be downloaded locally by the operator per `docs/DATASET_SOURCES.md`.
- **Reproducible Training Command:**
  ```powershell
  .venv\Scripts\python.exe ml\image_classifier\train.py --data-dir ml\datasets\image_relevance
  ```
- **Runtime Behavior While Uninstalled:** InfraGuard transparently informs citizens that automated AI image verification is unavailable, enforces full Pillow security & decompression-bomb validation, and routes verified image files through the clearly labeled **Manual Administrative Review** pathway without claiming AI verification.

## 3. Duplicate & Nearby Related Issue Detection Thresholds
- **Geographic Distance:** `100 meters` (`DUPLICATE_MAX_DISTANCE_METERS`)
- **TF-IDF Cosine Similarity:** `0.70` (`DUPLICATE_MIN_TEXT_SIMILARITY`)
- **Time Window:** `30 days` (`DUPLICATE_TIME_WINDOW_DAYS`)
- **Related Cross-Domain Inspection Radius:** `120 meters` (`RELATED_ISSUE_RADIUS_METERS`) — flags nearby Road + Drainage reports for combined inspection without asserting causation, and separates recurring post-repair wear near `Resolved` complaints from active duplicates.
