"""Complete Citizen Experience routes:
- Personalized Dashboard & Notifications
- 4-Step Photo-First Complaint Wizard (with real image verification, duplicate check, idempotency)
- Searchable/Filterable My Complaints
- Complaint Details, ReportLab PDF Download & Post-Resolution Feedback
"""

from __future__ import annotations

import secrets
from datetime import datetime, timezone
from pathlib import Path

from flask import (
    abort,
    current_app,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    send_file,
    session,
    url_for,
)
from flask_login import current_user
from sqlalchemy import or_

from app.citizen import citizen_bp
from app.extensions import db, limiter
from app.models.complaint import (
    Complaint,
    ComplaintPhotograph,
    DuplicateComplaintMatch,
    LinkedComplaintReporter,
)
from app.models.constants import (
    ComplaintCategory,
    ComplaintStatus,
    PriorityLevel,
    UserRole,
    VerificationDecision,
)
from app.models.engagement import CitizenFeedback, Notification
from app.models.user import User
from app.models.workflow import (
    ComplaintStatusHistory,
    MaintenanceProgressUpdate,
    RepairEvidence,
)
from app.services.audit import create_notification, log_audit_event
from app.services.duplicate_detector import find_potential_duplicates
from app.services.image_verification import (
    AUTHENTICITY_DISCLAIMER,
    IRRELEVANT_ERROR_MESSAGE,
    TRAINING_COMMAND,
    ImageValidationError,
    cleanup_abandoned_uploads,
    validate_and_store_complaint_photo,
)
from app.services.pdf_report import generate_complaint_pdf
from app.services.stats import get_citizen_dashboard_stats
from app.utils.decorators import citizen_required
from app.utils.permissions import can_access_complaint
from ml.text_classifier.inference import ComplaintTextClassifier

_TEXT_CLASSIFIER: ComplaintTextClassifier | None = None


def _get_text_classifier() -> ComplaintTextClassifier:
    global _TEXT_CLASSIFIER
    if _TEXT_CLASSIFIER is None:
        _TEXT_CLASSIFIER = ComplaintTextClassifier(
            current_app.config.get("TEXT_MODEL_PATH")
        )
    return _TEXT_CLASSIFIER

ROAD_ISSUE_TYPES = [
    "Pothole",
    "Road cracks",
    "Damaged road surface",
    "Other road hazard",
]

DRAINAGE_ISSUE_TYPES = [
    "Blocked drain",
    "Overflowing drainage",
    "Broken drainage cover",
    "Waterlogging",
    "Other drainage problem",
]

ALL_WIZARD_ISSUE_TYPES = ROAD_ISSUE_TYPES + DRAINAGE_ISSUE_TYPES

PREDICTED_TO_WIZARD = {
    ComplaintCategory.POTHOLE: ("Road", "Pothole"),
    ComplaintCategory.ROAD_CRACK: ("Road", "Road cracks"),
    ComplaintCategory.ROAD_SUBSIDENCE: ("Road", "Damaged road surface"),
    ComplaintCategory.DAMAGED_CURB: ("Road", "Other road hazard"),
    ComplaintCategory.BLOCKED_DRAIN: ("Drainage", "Blocked drain"),
    ComplaintCategory.BROKEN_MANHOLE: ("Drainage", "Broken drainage cover"),
    ComplaintCategory.WATERLOGGING: ("Drainage", "Waterlogging"),
}


def _get_draft() -> dict:
    draft = session.get("report_draft")
    if not isinstance(draft, dict):
        draft = {
            "primary_photo_id": None,
            "extra_photo_ids": [],
            "manual_review_opt_in": False,
            "service_group": "Road",
            "issue_type": "Pothole",
            "description": "",
            "latitude": None,
            "longitude": None,
            "address_text": "",
            "ward_or_zone": "",
            "idempotency_token": secrets.token_urlsafe(24),
        }
        session["report_draft"] = draft
        session.modified = True
    return draft


def _save_draft(draft: dict) -> None:
    session["report_draft"] = draft
    session.modified = True


def _load_owned_draft_photo(photo_id: int | None) -> ComplaintPhotograph | None:
    if not photo_id:
        return None
    photo = db.session.get(ComplaintPhotograph, int(photo_id))
    if (
        photo is None
        or photo.uploaded_by_id != current_user.id
        or photo.complaint_id is not None
    ):
        return None
    return photo


def _generate_unique_reference_code() -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"IG-{year}-"
    count = Complaint.query.filter(Complaint.reference_code.like(f"{prefix}%")).count()
    seq = count + 1
    while True:
        candidate = f"{prefix}{seq:04d}"
        if not Complaint.query.filter_by(reference_code=candidate).first():
            return candidate
        seq += 1


# ==========================================================================
# 1. CITIZEN DASHBOARD & NOTIFICATIONS
# ==========================================================================
@citizen_bp.route("/dashboard")
@citizen_required
def dashboard():
    stats = get_citizen_dashboard_stats(current_user.id)
    recent_complaints = (
        Complaint.query.filter_by(reporter_id=current_user.id)
        .order_by(Complaint.created_at.desc())
        .limit(5)
        .all()
    )
    linked_rows = (
        LinkedComplaintReporter.query.filter_by(user_id=current_user.id)
        .order_by(LinkedComplaintReporter.linked_at.desc())
        .limit(5)
        .all()
    )
    linked_complaints = [row.complaint for row in linked_rows if row.complaint is not None]
    notifications = (
        Notification.query.filter_by(recipient_id=current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(6)
        .all()
    )
    unread_count = Notification.query.filter_by(
        recipient_id=current_user.id, is_read=False
    ).count()

    return render_template(
        "citizen/dashboard.html",
        stats=stats,
        complaints=recent_complaints,
        linked_complaints=linked_complaints,
        notifications=notifications,
        unread_count=unread_count,
    )


@citizen_bp.route("/notifications/read-all", methods=["POST"])
@citizen_required
def mark_notifications_read():
    Notification.query.filter_by(recipient_id=current_user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    flash("All notifications marked as read.", "info")
    return redirect(url_for("citizen.dashboard"))


# ==========================================================================
# 2. PHOTO-FIRST 4-STEP COMPLAINT WIZARD
# ==========================================================================
@citizen_bp.route("/report")
@citizen_required
def report_start():
    cleanup_abandoned_uploads(max_age_hours=24)
    if request.args.get("new") == "1":
        session.pop("report_draft", None)
    _get_draft()
    return redirect(url_for("citizen.report_step1"))


@citizen_bp.route("/report/api/upload-photo", methods=["POST"])
@citizen_required
@limiter.limit("20 per hour")
def upload_draft_photo():
    """AJAX endpoint for secure photo upload + real server-side relevance verification."""
    file_obj = request.files.get("photo")
    is_primary = request.form.get("is_primary", "true").lower() == "true"

    try:
        photo, verification, inference = validate_and_store_complaint_photo(
            file_obj, user_id=current_user.id, is_primary=is_primary
        )
    except ImageValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400

    draft = _get_draft()
    if is_primary:
        # Remove previous unattached primary photo if replacing
        old_id = draft.get("primary_photo_id")
        if old_id and old_id != photo.id:
            old_photo = _load_owned_draft_photo(old_id)
            if old_photo:
                try:
                    (Path(current_app.config["COMPLAINT_UPLOAD_DIR"]) / old_photo.stored_filename).unlink(missing_ok=True)
                except OSError:
                    pass
                db.session.delete(old_photo)
                db.session.commit()

        draft["primary_photo_id"] = photo.id
        draft["manual_review_opt_in"] = False
        if inference.suggested_group and inference.suggested_issue_type:
            draft["service_group"] = inference.suggested_group
            draft["issue_type"] = inference.suggested_issue_type
    else:
        extras = list(draft.get("extra_photo_ids") or [])
        if len(extras) < 3 and photo.id not in extras:
            extras.append(photo.id)
        draft["extra_photo_ids"] = extras
    _save_draft(draft)

    can_proceed = verification.decision == VerificationDecision.RELEVANT
    allow_manual_review = verification.decision == VerificationDecision.UNCERTAIN

    return jsonify(
        {
            "ok": True,
            "photo_id": photo.id,
            "photo_url": url_for("public.serve_complaint_photo", photo_id=photo.id),
            "decision": verification.decision,
            "confidence": verification.confidence_score,
            "predicted_category": verification.predicted_label,
            "message": verification.explanation,
            "can_proceed": can_proceed,
            "allow_manual_review": allow_manual_review,
            "model_available": inference.model_available,
            "is_ai_verified": inference.is_ai_verified,
            "disclaimer": AUTHENTICITY_DISCLAIMER,
            "training_command": None if inference.model_available else TRAINING_COMMAND,
        }
    )


@citizen_bp.route("/report/api/suggest-category", methods=["POST"])
@citizen_required
def suggest_category_from_text():
    """Classify a citizen's description with TF-IDF + Logistic Regression (editable suggestion)."""
    payload = request.get_json(silent=True) or {}
    text = (payload.get("description") or "").strip()
    if len(text) < 8:
        return jsonify({"ok": False, "error": "Enter at least 8 characters first."}), 400

    clf = _get_text_classifier()
    result = clf.predict(
        text,
        min_confidence=float(
            current_app.config.get("TEXT_CLASSIFIER_MIN_CONFIDENCE", 0.52)
        ),
    )
    return jsonify(
        {
            "ok": True,
            "suggested_group": result.category,
            "confidence": result.confidence,
            "probabilities": result.probabilities,
            "model_available": result.model_available,
            "model_version": result.model_version,
        }
    )


@citizen_bp.route("/report/api/remove-photo/<int:photo_id>", methods=["POST"])
@citizen_required
def remove_draft_photo(photo_id: int):
    photo = _load_owned_draft_photo(photo_id)
    if photo is None:
        return jsonify({"ok": False, "error": "Draft photo not found."}), 404

    draft = _get_draft()
    if draft.get("primary_photo_id") == photo.id:
        draft["primary_photo_id"] = None
        draft["manual_review_opt_in"] = False
    if photo.id in (draft.get("extra_photo_ids") or []):
        draft["extra_photo_ids"] = [pid for pid in draft["extra_photo_ids"] if pid != photo.id]
    _save_draft(draft)

    try:
        (Path(current_app.config["COMPLAINT_UPLOAD_DIR"]) / photo.stored_filename).unlink(missing_ok=True)
    except OSError:
        pass
    db.session.delete(photo)
    db.session.commit()
    return jsonify({"ok": True})


@citizen_bp.route("/report/step-1", methods=["GET", "POST"])
@citizen_required
def report_step1():
    draft = _get_draft()
    primary_photo = _load_owned_draft_photo(draft.get("primary_photo_id"))
    verification = primary_photo.verification_result if primary_photo else None

    if request.method == "POST":
        # Support non-JS fallback file upload directly on Step 1 form
        uploaded_file = request.files.get("photo")
        if uploaded_file and uploaded_file.filename:
            try:
                primary_photo, verification, inference = validate_and_store_complaint_photo(
                    uploaded_file, user_id=current_user.id, is_primary=True
                )
                draft["primary_photo_id"] = primary_photo.id
                if inference.suggested_group and inference.suggested_issue_type:
                    draft["service_group"] = inference.suggested_group
                    draft["issue_type"] = inference.suggested_issue_type
                _save_draft(draft)
            except ImageValidationError as exc:
                flash(str(exc), "danger")
                return render_template(
                    "citizen/wizard_step1.html",
                    draft=draft,
                    photo=primary_photo,
                    verification=verification,
                ), 400

        if primary_photo is None or verification is None:
            flash("Please upload a road or drainage photograph before continuing.", "warning")
            return render_template(
                "citizen/wizard_step1.html",
                draft=draft,
                photo=None,
                verification=None,
            ), 400

        if verification.decision == VerificationDecision.IRRELEVANT:
            flash(IRRELEVANT_ERROR_MESSAGE, "danger")
            return render_template(
                "citizen/wizard_step1.html",
                draft=draft,
                photo=primary_photo,
                verification=verification,
            ), 400

        if verification.decision == VerificationDecision.UNCERTAIN:
            if request.form.get("manual_review_opt_in") != "1":
                flash(
                    "Image relevance is uncertain. Please retake the photograph or confirm manual-review submission.",
                    "warning",
                )
                return render_template(
                    "citizen/wizard_step1.html",
                    draft=draft,
                    photo=primary_photo,
                    verification=verification,
                ), 400
            draft["manual_review_opt_in"] = True
        else:
            draft["manual_review_opt_in"] = False

        _save_draft(draft)
        return redirect(url_for("citizen.report_step2"))

    return render_template(
        "citizen/wizard_step1.html",
        draft=draft,
        photo=primary_photo,
        verification=verification,
    )


def _ensure_step1_complete(draft: dict) -> tuple[ComplaintPhotograph | None, bool]:
    photo = _load_owned_draft_photo(draft.get("primary_photo_id"))
    if photo is None or photo.verification_result is None:
        return None, False
    decision = photo.verification_result.decision
    if decision == VerificationDecision.RELEVANT:
        return photo, True
    if decision == VerificationDecision.UNCERTAIN and draft.get("manual_review_opt_in"):
        return photo, True
    return photo, False


@citizen_bp.route("/report/step-2", methods=["GET", "POST"])
@citizen_required
def report_step2():
    draft = _get_draft()
    primary_photo, step1_ok = _ensure_step1_complete(draft)
    if not step1_ok:
        flash("Please upload and verify a photograph first (Step 1).", "warning")
        return redirect(url_for("citizen.report_step1"))

    if request.method == "POST":
        service_group = (request.form.get("service_group") or "").strip()
        issue_type = (request.form.get("issue_type") or "").strip()
        description = (request.form.get("description") or "").strip()

        if service_group not in ("Road", "Drainage"):
            flash("Please choose Road or Drainage as the main category.", "danger")
            return render_template(
                "citizen/wizard_step2.html",
                draft=draft,
                photo=primary_photo,
                road_types=ROAD_ISSUE_TYPES,
                drainage_types=DRAINAGE_ISSUE_TYPES,
            ), 400

        valid_types = ROAD_ISSUE_TYPES if service_group == "Road" else DRAINAGE_ISSUE_TYPES
        if issue_type not in valid_types:
            flash("Please select a valid issue type for the chosen category.", "danger")
            return render_template(
                "citizen/wizard_step2.html",
                draft=draft,
                photo=primary_photo,
                road_types=ROAD_ISSUE_TYPES,
                drainage_types=DRAINAGE_ISSUE_TYPES,
            ), 400

        if len(description) < 10 or len(description) > 1000:
            flash("Please provide a short description (10 to 1,000 characters).", "danger")
            return render_template(
                "citizen/wizard_step2.html",
                draft=draft,
                photo=primary_photo,
                road_types=ROAD_ISSUE_TYPES,
                drainage_types=DRAINAGE_ISSUE_TYPES,
            ), 400

        # Optional additional photograph
        extra_file = request.files.get("extra_photo")
        if extra_file and extra_file.filename:
            try:
                extra_photo, _ver, _inf = validate_and_store_complaint_photo(
                    extra_file, user_id=current_user.id, is_primary=False
                )
                extras = list(draft.get("extra_photo_ids") or [])
                if len(extras) < 3:
                    extras.append(extra_photo.id)
                draft["extra_photo_ids"] = extras
            except ImageValidationError as exc:
                flash(f"Additional photo skipped: {exc}", "warning")

        draft["service_group"] = service_group
        draft["issue_type"] = issue_type
        draft["description"] = description
        _save_draft(draft)
        return redirect(url_for("citizen.report_step3"))

    extra_photos = [
        p
        for pid in (draft.get("extra_photo_ids") or [])
        if (p := _load_owned_draft_photo(pid)) is not None
    ]
    return render_template(
        "citizen/wizard_step2.html",
        draft=draft,
        photo=primary_photo,
        extra_photos=extra_photos,
        road_types=ROAD_ISSUE_TYPES,
        drainage_types=DRAINAGE_ISSUE_TYPES,
    )


@citizen_bp.route("/report/step-3", methods=["GET", "POST"])
@citizen_required
def report_step3():
    draft = _get_draft()
    primary_photo, step1_ok = _ensure_step1_complete(draft)
    if not step1_ok:
        flash("Please complete Step 1 first.", "warning")
        return redirect(url_for("citizen.report_step1"))
    if not draft.get("description") or draft.get("issue_type") not in ALL_WIZARD_ISSUE_TYPES:
        flash("Please describe the issue in Step 2 first.", "warning")
        return redirect(url_for("citizen.report_step2"))

    if request.method == "POST":
        address_text = (request.form.get("address_text") or "").strip()[:255]
        ward_or_zone = (request.form.get("ward_or_zone") or "").strip()[:100]
        try:
            latitude = float(request.form.get("latitude", ""))
            longitude = float(request.form.get("longitude", ""))
        except (TypeError, ValueError):
            flash(
                "Please select a location on the map or enter valid latitude and longitude coordinates.",
                "danger",
            )
            return render_template("citizen/wizard_step3.html", draft=draft), 400

        if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
            flash("Coordinates are out of valid geographic bounds.", "danger")
            return render_template("citizen/wizard_step3.html", draft=draft), 400

        if len(address_text) < 4:
            flash("Please provide a street name, intersection, or nearby landmark.", "danger")
            return render_template("citizen/wizard_step3.html", draft=draft), 400

        draft["latitude"] = round(latitude, 6)
        draft["longitude"] = round(longitude, 6)
        draft["address_text"] = address_text
        draft["ward_or_zone"] = ward_or_zone or "General Zone"
        _save_draft(draft)
        return redirect(url_for("citizen.report_step4"))

    return render_template("citizen/wizard_step3.html", draft=draft)


@citizen_bp.route("/report/step-4", methods=["GET", "POST"])
@citizen_required
def report_step4():
    draft = _get_draft()
    primary_photo, step1_ok = _ensure_step1_complete(draft)
    if not step1_ok:
        return redirect(url_for("citizen.report_step1"))
    if not draft.get("description"):
        return redirect(url_for("citizen.report_step2"))
    if draft.get("latitude") is None or draft.get("longitude") is None:
        return redirect(url_for("citizen.report_step3"))

    duplicates = find_potential_duplicates(
        latitude=float(draft["latitude"]),
        longitude=float(draft["longitude"]),
        category=draft["issue_type"],
        description=draft["description"],
    )

    if request.method == "POST":
        submitted_token = (request.form.get("idempotency_token") or "").strip()
        completed_map = session.get("completed_report_tokens") or {}
        if submitted_token and submitted_token in completed_map:
            return redirect(
                url_for(
                    "citizen.report_confirmation",
                    reference_code=completed_map[submitted_token],
                )
            )

        if submitted_token != draft.get("idempotency_token"):
            flash("Your submission session refreshed. Please review and submit again.", "warning")
            return redirect(url_for("citizen.report_step4"))

        ref_code = _generate_unique_reference_code()
        title = f"{draft['issue_type']} near {draft['address_text']}"[:160]
        verification = primary_photo.verification_result

        complaint = Complaint(
            reference_code=ref_code,
            reporter_id=current_user.id,
            title=title,
            description=draft["description"],
            category=draft["issue_type"],
            predicted_category=verification.predicted_label if verification else None,
            priority=PriorityLevel.MEDIUM,
            status=ComplaintStatus.PENDING_REVIEW,
            requires_manual_image_review=bool(draft.get("manual_review_opt_in")),
            is_demo_record=False,
            latitude=float(draft["latitude"]),
            longitude=float(draft["longitude"]),
            address_text=draft["address_text"],
            ward_or_zone=draft.get("ward_or_zone") or "General Zone",
        )
        db.session.add(complaint)
        db.session.flush()

        # Attach primary and optional extra photographs
        primary_photo.complaint_id = complaint.id
        primary_photo.is_primary = True
        for extra_id in draft.get("extra_photo_ids") or []:
            extra = _load_owned_draft_photo(extra_id)
            if extra is not None:
                extra.complaint_id = complaint.id
                extra.is_primary = False

        # Record initial immutable status history
        history_note = (
            "Citizen submitted report (flagged for manual image review)."
            if complaint.requires_manual_image_review
            else "Citizen submitted verified road/drainage report."
        )
        db.session.add(
            ComplaintStatusHistory(
                complaint_id=complaint.id,
                previous_status=None,
                new_status=ComplaintStatus.PENDING_REVIEW,
                changed_by_id=current_user.id,
                remarks=history_note,
            )
        )

        # Persist any detected potential duplicates for admin triage
        for dup in duplicates:
            db.session.add(
                DuplicateComplaintMatch(
                    source_complaint_id=complaint.id,
                    matched_complaint_id=dup["complaint_id"],
                    similarity_score=dup["similarity_score"],
                    distance_meters=dup["distance_meters"],
                    resolution_status="flagged",
                )
            )

        # Notify citizen + all active administrators
        create_notification(
            recipient_id=current_user.id,
            title=f"Report {ref_code} Submitted",
            message=f"Your {complaint.category} report is now Pending Review.",
            complaint_id=complaint.id,
            commit=False,
        )
        admins = User.query.filter_by(role=UserRole.ADMIN, is_active_account=True).all()
        for admin_user in admins:
            create_notification(
                recipient_id=admin_user.id,
                title=f"New Citizen Report: {ref_code}",
                message=f"{complaint.category} reported at {complaint.address_text}.",
                complaint_id=complaint.id,
                notification_type="new_complaint",
                commit=False,
            )

        log_audit_event(
            actor_id=current_user.id,
            action="citizen.complaint_submitted",
            target_type="complaint",
            target_id=complaint.id,
            details=f"Created complaint {ref_code} ({complaint.category}).",
            commit=False,
        )

        db.session.commit()

        # Record idempotency token and clear draft
        completed_map[submitted_token] = ref_code
        session["completed_report_tokens"] = completed_map
        session.pop("report_draft", None)
        session.modified = True

        return redirect(url_for("citizen.report_confirmation", reference_code=ref_code))

    extra_photos = [
        p
        for pid in (draft.get("extra_photo_ids") or [])
        if (p := _load_owned_draft_photo(pid)) is not None
    ]
    return render_template(
        "citizen/wizard_step4.html",
        draft=draft,
        photo=primary_photo,
        verification=primary_photo.verification_result,
        extra_photos=extra_photos,
        duplicates=duplicates,
    )


@citizen_bp.route("/report/link-duplicate/<int:complaint_id>", methods=["POST"])
@citizen_required
def link_duplicate_complaint(complaint_id: int):
    """Allow citizen to subscribe to an existing nearby active complaint instead of duplicating."""
    existing = db.session.get(Complaint, complaint_id)
    if existing is None or existing.status not in ComplaintStatus.ACTIVE_STATES:
        flash("That complaint is no longer open for linking.", "warning")
        return redirect(url_for("citizen.report_step4"))

    already_linked = LinkedComplaintReporter.query.filter_by(
        complaint_id=existing.id, user_id=current_user.id
    ).first()
    if already_linked is None and existing.reporter_id != current_user.id:
        db.session.add(
            LinkedComplaintReporter(
                complaint_id=existing.id,
                user_id=current_user.id,
                note="Confirmed same nearby issue during reporting wizard.",
            )
        )

    # Optionally attach draft photograph as additional evidence to the existing complaint
    if request.form.get("attach_evidence") == "1":
        draft = _get_draft()
        draft_photo = _load_owned_draft_photo(draft.get("primary_photo_id"))
        if draft_photo is not None:
            draft_photo.complaint_id = existing.id
            draft_photo.is_primary = False

    create_notification(
        recipient_id=current_user.id,
        title=f"Linked to {existing.reference_code}",
        message=f"You will receive updates for '{existing.title}'.",
        complaint_id=existing.id,
        commit=False,
    )
    db.session.commit()

    session.pop("report_draft", None)
    session.modified = True
    flash(
        f"You have been linked to existing report {existing.reference_code} and will receive status updates.",
        "success",
    )
    return redirect(url_for("citizen.complaint_detail", complaint_id=existing.id))


@citizen_bp.route("/report/confirmation/<reference_code>")
@citizen_required
def report_confirmation(reference_code: str):
    complaint = Complaint.query.filter_by(
        reference_code=reference_code, reporter_id=current_user.id
    ).first()
    if complaint is None:
        abort(404)
    return render_template("citizen/report_confirmation.html", complaint=complaint)


# ==========================================================================
# 3. MY COMPLAINTS (SEARCHABLE & FILTERABLE)
# ==========================================================================
@citizen_bp.route("/complaints")
@citizen_required
def my_complaints():
    search_q = (request.args.get("q") or "").strip()
    status_filter = (request.args.get("status") or "all").strip()
    category_filter = (request.args.get("category") or "all").strip()

    linked_ids = [
        row.complaint_id
        for row in LinkedComplaintReporter.query.filter_by(user_id=current_user.id).all()
    ]
    ownership_filter = (
        or_(Complaint.reporter_id == current_user.id, Complaint.id.in_(linked_ids))
        if linked_ids
        else (Complaint.reporter_id == current_user.id)
    )

    query = Complaint.query.filter(ownership_filter)
    if search_q:
        like_term = f"%{search_q}%"
        query = query.filter(
            or_(
                Complaint.reference_code.ilike(like_term),
                Complaint.title.ilike(like_term),
                Complaint.address_text.ilike(like_term),
                Complaint.category.ilike(like_term),
            )
        )
    if status_filter != "all" and status_filter in ComplaintStatus.ALL:
        query = query.filter(Complaint.status == status_filter)
    if category_filter != "all":
        query = query.filter(Complaint.category == category_filter)

    complaints = query.order_by(Complaint.updated_at.desc()).all()

    return render_template(
        "citizen/my_complaints.html",
        complaints=complaints,
        search_q=search_q,
        status_filter=status_filter,
        category_filter=category_filter,
        all_statuses=ComplaintStatus.ALL,
        all_categories=ALL_WIZARD_ISSUE_TYPES + list(ComplaintCategory.ALL),
    )


# ==========================================================================
# 4. COMPLAINT DETAILS, PDF DOWNLOAD & POST-RESOLUTION FEEDBACK
# ==========================================================================
@citizen_bp.route("/complaints/<int:complaint_id>")
@citizen_required
def complaint_detail(complaint_id: int):
    """Display citizen-safe complaint details (no internal admin notes or worker PII)."""
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None or not can_access_complaint(current_user, complaint):
        abort(404)

    progress_updates = (
        MaintenanceProgressUpdate.query.filter_by(complaint_id=complaint.id)
        .order_by(MaintenanceProgressUpdate.created_at.desc())
        .all()
    )
    approved_evidence = (
        RepairEvidence.query.filter_by(
            complaint_id=complaint.id, verification_status="approved"
        )
        .order_by(RepairEvidence.uploaded_at.desc())
        .all()
    )
    rejection_entry = None
    if complaint.status == ComplaintStatus.REJECTED:
        rejection_entry = (
            ComplaintStatusHistory.query.filter_by(
                complaint_id=complaint.id, new_status=ComplaintStatus.REJECTED
            )
            .order_by(ComplaintStatusHistory.created_at.desc())
            .first()
        )

    can_submit_feedback = (
        complaint.status == ComplaintStatus.RESOLVED
        and complaint.reporter_id == current_user.id
        and complaint.feedback is None
    )

    return render_template(
        "citizen/complaint_detail.html",
        complaint=complaint,
        progress_updates=progress_updates,
        approved_evidence=approved_evidence,
        rejection_entry=rejection_entry,
        can_submit_feedback=can_submit_feedback,
    )


@citizen_bp.route("/complaints/<int:complaint_id>/pdf")
@citizen_required
def complaint_pdf(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None or not can_access_complaint(current_user, complaint):
        abort(404)

    pdf_bytes = generate_complaint_pdf(complaint)
    return send_file(
        pdf_bytes,
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"{complaint.reference_code}.pdf",
    )


@citizen_bp.route("/complaints/<int:complaint_id>/feedback", methods=["POST"])
@citizen_required
def submit_feedback(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None or complaint.reporter_id != current_user.id:
        abort(404)

    if complaint.status != ComplaintStatus.RESOLVED:
        flash("Feedback can only be submitted after a complaint is Resolved.", "warning")
        return redirect(url_for("citizen.complaint_detail", complaint_id=complaint.id))

    if complaint.feedback is not None:
        flash("You have already submitted feedback for this complaint.", "info")
        return redirect(url_for("citizen.complaint_detail", complaint_id=complaint.id))

    try:
        rating = int(request.form.get("rating", "0"))
    except ValueError:
        rating = 0
    comment = (request.form.get("comment") or "").strip()[:1000]

    if rating < 1 or rating > 5:
        flash("Please select a rating between 1 and 5 stars.", "danger")
        return redirect(url_for("citizen.complaint_detail", complaint_id=complaint.id))

    fb = CitizenFeedback(
        complaint_id=complaint.id,
        citizen_id=current_user.id,
        rating=rating,
        comment=comment or None,
    )
    db.session.add(fb)
    db.session.commit()

    log_audit_event(
        actor_id=current_user.id,
        action="citizen.feedback_submitted",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Citizen rated resolution {rating}/5.",
    )
    flash("Thank you! Your feedback has been recorded.", "success")
    return redirect(url_for("citizen.complaint_detail", complaint_id=complaint.id))
