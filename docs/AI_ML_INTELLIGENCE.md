# InfraGuard — AI, Machine Learning & Intelligent Features Documentation

## 1. Complaint Text Classification (`tfidf-logreg-v1.0`)

### Architecture
- **Pipeline**: Scikit-learn `TfidfVectorizer` (`ngram_range=(1, 2)`, `sublinear_tf=True`, English stop words) + L2-regularized Multinomial Logistic Regression (`C=2.0`, L-BFGS-B solver).
- **Portability**: Uses `sklearn.linear_model.LogisticRegression` when available, with an automatic mathematically identical `SciPyLogisticRegression(L-BFGS-B)` fallback (`backend/app/ml/logreg_estimator.py`) if Windows Application Control blocks scikit-learn's compiled `_seq_dataset` Cython DLL.
- **Model Artifact**: `backend/app/ml/artifacts/complaint_classifier_v1.joblib`
- **No Unverified Auto-Retraining**: Retraining is strictly manual via `python -m app.ml.train_classifier`.

### Dataset & Measured Evaluation Results
- **Source**: Curated civic infrastructure dataset (`backend/app/ml/datasets/complaints_training_dataset.csv`).
- **Size**: **180 labeled examples** (60 `road_repair`, 60 `drainage`, 60 `other`), including common spelling variations and citizen phrasing.
- **Split**: Stratified 80/20 (`144` train / `36` held-out test, `random_state=42`). Test data is never seen during training.
- **Measured Test Metrics** (saved in `backend/app/ml/artifacts/evaluation_report.json`):
  - **Held-Out Test Accuracy**: **91.67%** (33/36)
  - **Macro F1**: **0.9164**
  - **Confusion Matrix** (`[drainage, other, road_repair]`): `[[11, 0, 1], [0, 12, 0], [0, 2, 10]]`

### Uncertainty & Safety
- Predictions below `ML_CONFIDENCE_THRESHOLD` (`0.60`) return `is_uncertain: true` and `needs_admin_review: true`.
- Complaints are **never** automatically rejected based on classification.
- If the model artifact is missing, `predict_complaint_category()` gracefully returns `available: false` and `needs_admin_review: true`.

### Training & Evaluation Commands
```bat
cd backend
venv\Scripts\python.exe -m app.ml.train_classifier
venv\Scripts\python.exe -m app.ml.evaluate_classifier
```

## 2. Intelligent Duplicate Complaint Detection

Implemented in `backend/app/services/duplicate_service.py` using `backend/app/ml/geospatial.py`:
- **Configurable Thresholds** (`backend/.env.example`):
  - `DUPLICATE_DISTANCE_METERS=100.0` (100 metres)
  - `DUPLICATE_SIMILARITY_THRESHOLD=0.70` (70% TF-IDF cosine similarity)
  - `DUPLICATE_WINDOW_DAYS=30` (30 days)
- **Geospatial Optimization**: Uses a lat/lng bounding box (`bounding_box_for_radius`) to leverage the `ix_complaints_geo` database index before computing exact Haversine distance in metres.
- **Strict 4-Condition Rule**: Blocks ONLY when **category matches**, **within 30 days**, **within 100 m**, AND **TF-IDF cosine similarity >= 70%**. Location proximity alone never blocks a complaint, and a nearby pothole never conflicts with a nearby blocked drain.
- **Concurrency Safety**: Re-evaluates duplicate criteria inside `create_complaint()` before committing and returns HTTP `409 Conflict` (`DUPLICATE_COMPLAINT`) with `existing_complaint_id`, `geo_distance_meters`, `similarity_percent`, `reason`, and `tracking_url` without creating a second record.

## 3. Related Complaint Detection & Rule-Based Priority Suggestions

- **Related Complaints** (`backend/app/services/related_service.py`): Finds nearby/similar reports within `500 m` / `90 days` and labels them explicitly as `"Possible relationship — for human review (not auto-merged)"`.
- **Priority Suggestions** (`backend/app/services/priority_service.py`): Transparently scores issue type, severity keywords, and nearby related report density, displaying explicit reasons and a disclaimer that system suggestions are not structural, safety, or legal assessments and may be overridden by administrators.

## 4. API Endpoints

- `POST /api/v1/ml/classify` (Authenticated) — Real-time category prediction & rule-based priority suggestion.
- `GET /api/v1/ml/model-info` (Admin) — Loaded model version, thresholds, and evaluation report.
- `POST /api/v1/complaints/check-duplicate` (Citizen) — Pre-submission duplicate verification.
- `GET /api/v1/complaints/<code>/related` (Admin) — Related complaint candidates.

## 5. Known Limitations

- The curated v1.0 dataset has 180 English-language examples; non-English or mixed-language (e.g., Roman Urdu) descriptions will produce lower confidence scores and flag `needs_admin_review: true`.
- TF-IDF cosine similarity measures lexical overlap rather than deep semantic paraphrases; very short or completely reworded descriptions may score below 70%.
- PostGIS is optional and not required; bounding-box + Haversine runs identically on both SQLite and PostgreSQL.
