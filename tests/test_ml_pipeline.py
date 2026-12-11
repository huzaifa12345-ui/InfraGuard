"""Automated tests for InfraGuard AI/ML pipelines:
- Real trained TF-IDF + Logistic Regression text classifier & Step 2 API
- Missing-model honest handling & MobileNetV3 decision outcomes (relevant/irrelevant/uncertain)
- Decompression bomb & corrupted image security validation
- Dataset validator (SHA-256 deduplication, corrupted skipping, leak-free group splitting)
- TF-IDF cosine similarity + Haversine duplicate detection & nearby related issue detection
"""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image
from werkzeug.datastructures import FileStorage

from app.extensions import db
from app.models import Complaint, ComplaintStatus
from app.services.duplicate_detector import (
    find_nearby_related_issues,
    find_potential_duplicates,
    tfidf_cosine_similarity,
)
from app.services.image_verification import (
    ImageValidationError,
    validate_and_store_complaint_photo,
)
from ml.image_classifier.dataset import (
    group_train_val_test_split,
    scan_and_validate_dataset,
)
from ml.image_classifier.inference import (
    ImageInferenceResult,
    MobileNetRelevanceClassifier,
)
from ml.text_classifier.inference import ComplaintTextClassifier


def _png_bytes(width: int = 128, height: int = 128, color=(90, 95, 100)) -> bytes:
    img = Image.new("RGB", (width, height), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_real_trained_text_classifier_and_wizard_api(client, seeded_users):
    clf = ComplaintTextClassifier()
    road_res = clf.predict("Deep asphalt pothole and cracked road surface near the crosswalk")
    assert road_res.model_available is True
    assert road_res.category == "Road"

    drain_res = clf.predict("Blocked storm drain overflowing with waterlogging near the manhole")
    assert drain_res.category == "Drainage"

    other_res = clf.predict("Need help updating my phone number and municipal holiday hours")
    assert other_res.category == "Other / Uncertain"

    # Verify citizen wizard AJAX endpoint uses the real trained classifier
    client.post(
        "/auth/login/citizen",
        data={"email": "citizen@infraguard.example", "password": "Password#123"},
    )
    resp = client.post(
        "/citizen/report/api/suggest-category",
        json={"description": "Blocked stormwater grate flooding the curb after rain"},
    )
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["ok"] is True
    assert data["suggested_group"] == "Drainage"
    assert data["model_available"] is True


def test_missing_image_model_is_honest_and_never_claims_ai_verified():
    clf = MobileNetRelevanceClassifier(model_path="ml/trained_models/nonexistent_model.pt")
    img = Image.new("RGB", (128, 128), (120, 120, 120))
    res = clf.predict(img)
    assert res.model_available is False
    assert res.is_ai_verified is False
    assert res.decision == "uncertain"
    assert "manual" in res.explanation.lower()


def test_image_validation_decompression_bomb_and_decision_routing(app, seeded_users):
    citizen = seeded_users["citizen"]

    # 1. Corrupted bytes rejected
    corrupted = FileStorage(stream=io.BytesIO(b"\x89PNG\r\n\x1a\ncorrupt"), filename="bad.png")
    with pytest.raises(ImageValidationError):
        validate_and_store_complaint_photo(corrupted, user_id=citizen.id)

    # 2. Pixel limit / decompression bomb guard enforced
    app.config["IMAGE_MAX_DECODED_PIXELS"] = 10_000  # 100x100 max
    oversized = FileStorage(stream=io.BytesIO(_png_bytes(200, 200)), filename="big.png")
    with pytest.raises(ImageValidationError):
        validate_and_store_complaint_photo(oversized, user_id=citizen.id)
    app.config["IMAGE_MAX_DECODED_PIXELS"] = 25_000_000

    # 3. Verify decision handling with a controlled classifier double (relevant & irrelevant)
    class _StubClassifier:
        def __init__(self, decision: str):
            self._decision = decision

        def predict(self, _img, **_kwargs):
            return ImageInferenceResult(
                decision=self._decision,
                confidence=0.88,
                predicted_class="Road Damage" if self._decision == "relevant" else "Irrelevant Image",
                suggested_group="Road" if self._decision == "relevant" else None,
                suggested_issue_type="Pothole" if self._decision == "relevant" else None,
                explanation=(
                    "Matched Road Damage"
                    if self._decision == "relevant"
                    else "Please upload a clear photograph showing a road or drainage problem."
                ),
                model_version="mobilenet_v3_small-cpu",
                model_available=True,
                is_ai_verified=True,
            )

    rel_file = FileStorage(stream=io.BytesIO(_png_bytes()), filename="road.png")
    photo_r, ver_r, inf_r = validate_and_store_complaint_photo(
        rel_file, user_id=citizen.id, classifier=_StubClassifier("relevant")
    )
    assert ver_r.decision == "relevant" and inf_r.is_ai_verified is True

    irrel_file = FileStorage(stream=io.BytesIO(_png_bytes()), filename="food.png")
    photo_i, ver_i, inf_i = validate_and_store_complaint_photo(
        irrel_file, user_id=citizen.id, classifier=_StubClassifier("irrelevant")
    )
    assert ver_i.decision == "irrelevant"
    assert "road or drainage problem" in ver_i.explanation


def test_dataset_validator_dedup_and_leak_free_group_split(tmp_path):
    road_dir = tmp_path / "Road Damage"
    drain_dir = tmp_path / "Drainage Problem"
    road_dir.mkdir()
    drain_dir.mkdir()

    # Create 12 unique images across distinct groups + 1 exact duplicate + 1 corrupted file
    for i in range(6):
        (road_dir / f"street{i}_frame1.png").write_bytes(_png_bytes(80, 80, (i * 20, 40, 50)))
        (drain_dir / f"drain{i}_frame1.png").write_bytes(_png_bytes(80, 80, (30, 50, i * 25)))

    # Add a related burst frame sharing group 'street0'
    (road_dir / "street0_frame2.png").write_bytes(_png_bytes(80, 80, (12, 41, 51)))
    # Exact SHA-256 duplicate of street0_frame1
    (road_dir / "street0_dup.png").write_bytes((road_dir / "street0_frame1.png").read_bytes())
    # Corrupted image file
    (road_dir / "corrupt.png").write_bytes(b"not-a-valid-png")

    samples, report = scan_and_validate_dataset(tmp_path)
    assert report["duplicates_removed"] == 1
    assert report["corrupted_skipped"] == 1
    assert report["total_valid"] == 13

    tr, val, te = group_train_val_test_split(samples, val_ratio=0.15, test_ratio=0.20, seed=42)
    tr_groups = {s.group_id for s in tr}
    val_groups = {s.group_id for s in val}
    te_groups = {s.group_id for s in te}
    assert tr_groups.isdisjoint(val_groups)
    assert tr_groups.isdisjoint(te_groups)
    assert val_groups.isdisjoint(te_groups)


def test_duplicate_detection_thresholds_and_nearby_related_issues(app, seeded_users):
    citizen = seeded_users["citizen"]
    assert tfidf_cosine_similarity(
        "Deep pothole on Oakridge Avenue crosswalk",
        "Deep pothole on Oakridge Avenue crosswalk",
    ) >= 0.99

    # Active road complaint at (31.5200, 74.3500)
    c_road = Complaint(
        reference_code="IG-ML-ROAD1",
        reporter_id=citizen.id,
        title="Deep pothole on Oakridge Avenue",
        description="Deep pothole on Oakridge Avenue causing hazard near crosswalk.",
        category="Pothole",
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.5200,
        longitude=74.3500,
        address_text="Oakridge Avenue",
    )
    # Nearby active drainage complaint ~45m away (cross-domain -> related, NOT duplicate)
    c_drain = Complaint(
        reference_code="IG-ML-DRAIN1",
        reporter_id=citizen.id,
        title="Blocked storm drain on Oakridge Avenue",
        description="Stormwater grate clogged with mud and leaves on Oakridge Avenue.",
        category="Blocked drain",
        status=ComplaintStatus.IN_PROGRESS,
        latitude=31.5204,
        longitude=74.3501,
        address_text="Oakridge Avenue",
    )
    # Old complaint (> 30 days ago) should NOT trigger duplicate alert
    c_old = Complaint(
        reference_code="IG-ML-OLD1",
        reporter_id=citizen.id,
        title="Deep pothole on Oakridge Avenue",
        description="Deep pothole on Oakridge Avenue causing hazard near crosswalk.",
        category="Pothole",
        status=ComplaintStatus.PENDING_REVIEW,
        latitude=31.5200,
        longitude=74.3500,
        address_text="Oakridge Avenue",
        created_at=datetime.now(timezone.utc) - timedelta(days=45),
    )
    # Resolved complaint nearby -> recurring post-repair damage, NOT active duplicate
    c_resolved = Complaint(
        reference_code="IG-ML-RES1",
        reporter_id=citizen.id,
        title="Previous pothole on Oakridge Avenue",
        description="Previously repaired asphalt pothole.",
        category="Pothole",
        status=ComplaintStatus.RESOLVED,
        latitude=31.5201,
        longitude=74.3500,
        address_text="Oakridge Avenue",
    )
    db.session.add_all([c_road, c_drain, c_old, c_resolved])
    db.session.commit()

    # 1. Nearby high-similarity complaint within 100m & 30 days matches ONLY c_road
    dups = find_potential_duplicates(
        latitude=31.5201,
        longitude=74.3500,
        category="Pothole",
        description="Deep pothole on Oakridge Avenue causing hazard near crosswalk.",
    )
    dup_refs = [d["reference_code"] for d in dups]
    assert "IG-ML-ROAD1" in dup_refs
    assert "IG-ML-OLD1" not in dup_refs
    assert "IG-ML-RES1" not in dup_refs

    # 2. Far away (> 100m) does NOT trigger duplicate
    far_dups = find_potential_duplicates(
        latitude=31.5350,
        longitude=74.3700,
        category="Pothole",
        description="Deep pothole on Oakridge Avenue causing hazard near crosswalk.",
    )
    assert far_dups == []

    # 3. Nearby related issues detect combined Road + Drainage AND recurring post-repair wear
    related = find_nearby_related_issues(radius_meters=120.0)
    assert len(related["combined_inspection"]) >= 1
    assert len(related["recurring_damage"]) >= 1
    assert related["recurring_damage"][0]["previous_resolved_ref"] == "IG-ML-RES1"
