# InfraGuard Model Card

## 1. Complaint Text Classifier (`text_classifier.joblib`)
- **Architecture:** Scikit-learn `Pipeline` (`TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)` + `LogisticRegression(class_weight="balanced", random_state=42)`).
- **Classes:** `Road`, `Drainage`, `Other / Uncertain`.
- **Intended Use:** Provide editable category suggestions to citizens during Step 2 of the reporting wizard and assist triage.
- **Thresholds:** Configurable via `TEXT_CLASSIFIER_MIN_CONFIDENCE` (default `0.52`). Predictions below this threshold default to `Other / Uncertain`.
- **Limitations:** Trained on a compact English civic-infrastructure corpus (`120` labeled examples). Ambiguous descriptions or non-English phrases may be routed to `Other / Uncertain` and always remain user-editable.

## 2. Image Relevance Classifier (`image_relevance_mobilenetv3.pt`)
- **Architecture:** PyTorch / Torchvision **MobileNetV3-Small** transfer learning (`ml/image_classifier/train.py`), CPU-compatible inference (`ml/image_classifier/inference.py`).
- **Classes:**
  - Relevant: `Road Damage`, `Drainage Problem`, `Waterlogging`
  - Irrelevant: `No Visible Infrastructure Issue`, `Irrelevant Image`
- **Decision Thresholds (Configurable in `app/config.py`):**
  - `IMAGE_RELEVANT_THRESHOLD` (default `0.72`) → `relevant`
  - `IMAGE_IRRELEVANT_THRESHOLD` (default `0.70`) → `irrelevant` (blocks normal submission)
  - Otherwise → `uncertain` (offers retake or flagged manual administrative review)
- **Authenticity Disclaimer:** Automated image relevance analysis estimates visual relevance only and **does not establish the authenticity, geographic location, or capture date of a photograph**.
- **Honest Missing-Model Behavior:** When `ml/trained_models/image_relevance_mobilenetv3.pt` is not installed, InfraGuard does **not** claim an image is AI-verified; it enforces full Pillow security checks (format, corruption, decompression bomb pixel limits, EXIF stripping) and offers a clearly labeled **Manual Administrative Review** pathway alongside the reproducible training command.
