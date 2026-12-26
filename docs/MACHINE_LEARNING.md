# InfraGuard — Machine Learning & Intelligent Features

## 1. Complaint Text Classifier (`tfidf-logreg-v1.0`)

InfraGuard includes a real, trainable **Scikit-learn TF-IDF + Logistic Regression** text classification pipeline (`backend/app/ml/classifier.py`) that categorizes complaint descriptions into:

1. `road_repair` (Road Repair)
2. `drainage` (Drainage)
3. `other` (Other Civic Infrastructure)

### Pipeline Details

- **Vectorizer**: `TfidfVectorizer(ngram_range=(1, 2), min_df=1, max_features=3000, sublinear_tf=True, stop_words="english")`
- **Classifier**: L2-regularized multinomial Logistic Regression (`C=2.0`, `max_iter=1000`). On Windows hosts where Application Control blocks `sklearn/utils/_seq_dataset.pyd`, the pipeline seamlessly uses a mathematically equivalent L2-regularized `scipy.optimize.minimize` (L-BFGS-B) fallback (`SciPyLogisticRegression`).
- **Dataset**: Curated, documented dataset (`backend/app/ml/dataset/civic_complaints_dataset.csv`) containing **180 realistic civic complaint descriptions** (60 per class) with phrasing variations and real-world municipal vocabulary.
- **Train / Test Split**: Stratified **80% train (144) / 20% held-out test (36)** (`random_state=42`). The test set is strictly excluded from training.

### Measured Evaluation Results

| Metric | Measured Value (Held-Out Test Set, n = 36) |
| --- | --- |
| Overall Accuracy | **91.67%** (33 / 36 correct) |
| Macro Precision | **92.31%** |
| Macro Recall | **91.67%** |
| Macro F1-Score | **91.57%** |

### Prediction Output & Human-in-the-Loop Policy

Every prediction returns:
- `predicted_category`
- `confidence` (0.0 – 1.0)
- `needs_admin_review` (`true` when `confidence < ML_CONFIDENCE_THRESHOLD`, default `0.60`)
- `model_version` (`tfidf-logreg-v1.0`)
- `predicted_at` (ISO-8601 UTC timestamp)

**Safety Policy**: InfraGuard **never** auto-rejects a complaint based on ML predictions, and **never** auto-retrains from unverified citizen submissions.

### Retraining & Evaluation Scripts

```powershell
cd backend
.\venv\Scripts\python.exe -m app.ml.train_model
.\venv\Scripts\python.exe -m app.ml.evaluate_model
```

## 2. Rule-Based Priority Suggestion Engine

`backend/app/ml/priority_engine.py` computes a transparent, auditable priority suggestion (`low`, `medium`, `high`, `critical`) using:
- Issue category and type (e.g., open manhole, collapsed road, severe waterlogging).
- High-urgency keywords in the complaint description.
- Count of nearby active related complaints within 250 m.

Administrators can always override the suggested priority during review.

## 3. Known Limitations

- Trained on 180 English civic examples; Urdu/Roman-Urdu or very short descriptions may yield lower confidence and trigger `needs_admin_review: true`.
- Priority suggestions are operational triage aids, not structural or legal safety assessments.
