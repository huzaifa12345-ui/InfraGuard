"""Complaints API routes (/api/v1/complaints/)."""

from __future__ import annotations

from flask import Blueprint, Response, current_app, g, request

from app.middleware.auth import require_auth, require_roles
from app.ml.classifier_service import predict_complaint_category
from app.models.base import UserRole, VerificationStatus
from app.models.complaint import DuplicateDetectionAttempt
from app.services.priority_service import suggest_complaint_priority
from app.services.related_service import find_related_complaints
from extensions import db
from sqlalchemy import select
from app.schemas.complaint_schema import (
    CreateComplaintRequest,
    ReviewComplaintRequest,
    VerifyWorkRequest,
)
from app.services.complaint_service import (
    add_complaint_image,
    assert_can_view_complaint,
    create_complaint,
    get_authorized_complaint_image,
    get_complaint_by_code,
    list_complaints_for_user,
    review_complaint,
    verify_submitted_work,
)
from app.services.duplicate_service import check_duplicate_candidate_for_submission
from app.utils.responses import success_response

complaints_bp = Blueprint("complaints", __name__, url_prefix="/api/v1/complaints")


@complaints_bp.get("/track/<string:complaint_code>")
def track_complaint_public(complaint_code: str):
    """Public-safe complaint tracking endpoint (never exposes private citizen details)."""
    complaint = get_complaint_by_code(complaint_code)
    timeline = [
        {
            "status": entry.new_status,
            "previous_status": entry.previous_status,
            "remarks": entry.remarks,
            "created_at": entry.created_at.isoformat() if entry.created_at else None,
        }
        for entry in complaint.status_history
    ]
    return success_response(
        data={
            "complaint_code": complaint.complaint_code,
            "category": complaint.category,
            "issue_type": complaint.issue_type,
            "severity": complaint.severity,
            "status": complaint.status,
            "ward_or_zone": complaint.ward_or_zone,
            "created_at": complaint.created_at.isoformat() if complaint.created_at else None,
            "updated_at": complaint.updated_at.isoformat() if complaint.updated_at else None,
            "resolved_at": complaint.resolved_at.isoformat() if complaint.resolved_at else None,
            "timeline": timeline,
        },
        message="Public complaint tracking details retrieved.",
    )


@complaints_bp.get("")
@complaints_bp.get("/")
@require_auth
def get_complaints():
    """Return role-scoped complaints (Citizen: own, Worker: assigned, Admin: all)."""
    limit = min(max(request.args.get("limit", default=50, type=int), 1), 100)
    offset = max(request.args.get("offset", default=0, type=int), 0)
    status = request.args.get("status")
    category = request.args.get("category")

    records = list_complaints_for_user(
        user=g.current_user,
        status=status,
        category=category,
        limit=limit,
        offset=offset,
    )
    items = []
    is_admin = g.current_user.role == UserRole.ADMIN
    for item in records:
        row = item.to_dict()
        if is_admin and item.citizen:
            row["citizen_name"] = item.citizen.full_name
            row["citizen_email"] = item.citizen.email
            active_asg = next((a for a in item.assignments if a.is_active), None)
            if active_asg:
                row["active_assignment"] = {
                    "id": active_asg.id,
                    "worker_id": active_asg.worker_id,
                    "worker_name": active_asg.worker.full_name if active_asg.worker else None,
                    "assignment_status": active_asg.assignment_status,
                }
        items.append(row)

    return success_response(
        data=items,
        message="Complaints retrieved.",
        meta={"count": len(items), "limit": limit, "offset": offset},
    )


@complaints_bp.post("")
@complaints_bp.post("/")
@require_roles(UserRole.CITIZEN)
def submit_complaint():
    """Citizen complaint submission supporting both JSON and multipart/form-data with images."""
    if request.content_type and request.content_type.startswith("multipart/form-data"):
        form_data = request.form.to_dict()
        payload = CreateComplaintRequest.model_validate(form_data)
        images = request.files.getlist("images") or (
            [request.files["image"]] if "image" in request.files else []
        )
    else:
        payload = CreateComplaintRequest.model_validate(request.get_json(silent=True) or {})
        images = []

    complaint = create_complaint(g.current_user, payload, image_files=images)
    data = complaint.to_dict()
    data["images"] = [img.to_dict() for img in complaint.images]
    return success_response(
        data=data,
        message=f"Complaint {complaint.complaint_code} submitted successfully.",
        status_code=201,
    )


@complaints_bp.post("/check-duplicate")
@require_roles(UserRole.CITIZEN)
def check_duplicate_pre_submit():
    """Pre-submission duplicate check using ML text similarity + geospatial proximity."""
    payload = CreateComplaintRequest.model_validate(request.get_json(silent=True) or {})
    result = check_duplicate_candidate_for_submission(
        title=payload.title,
        description=payload.description,
        category=payload.category,
        latitude=payload.latitude,
        longitude=payload.longitude,
        citizen_id=g.current_user.id,
    )
    return success_response(data=result, message=result["message"])


@complaints_bp.get("/<string:complaint_code>")
@require_auth
def get_single_complaint(complaint_code: str):
    """Retrieve complaint details after verifying role and ownership (privacy-filtered for citizens)."""
    complaint = get_complaint_by_code(complaint_code)
    assert_can_view_complaint(g.current_user, complaint)

    data = complaint.to_dict()
    data["images"] = [
        {
            **img.to_dict(),
            "download_url": f"/api/v1/complaints/{complaint.complaint_code}/images/{img.id}/file",
        }
        for img in complaint.images
    ]
    data["status_history"] = [
        {
            "id": entry.id,
            "previous_status": entry.previous_status,
            "new_status": entry.new_status,
            "remarks": entry.remarks,
            "created_at": entry.created_at.isoformat() if entry.created_at else None,
        }
        for entry in complaint.status_history
    ]

    if g.current_user.role == UserRole.CITIZEN:
        # Only expose approved repair evidence to citizens; strip internal admin/worker IDs & notes
        data["repair_evidence"] = [
            {
                "id": ev.id,
                "assignment_id": ev.assignment_id,
                "evidence_type": ev.evidence_type,
                "mime_type": ev.mime_type,
                "notes": ev.notes,
                "verified_at": ev.verified_at.isoformat() if ev.verified_at else None,
                "download_url": f"/api/v1/assignments/{ev.assignment_id}/evidence/{ev.id}/file",
            }
            for ev in complaint.repair_evidence
            if ev.verification_status == VerificationStatus.APPROVED
        ]
    else:
        if complaint.citizen:
            data["citizen"] = {
                "id": complaint.citizen.id,
                "full_name": complaint.citizen.full_name,
                "email": complaint.citizen.email,
                "phone": complaint.citizen.phone,
            }
        active_asg = next((a for a in complaint.assignments if a.is_active), None)
        data["active_assignment"] = (
            {
                **active_asg.to_dict(),
                "worker_name": active_asg.worker.full_name if active_asg.worker else None,
            }
            if active_asg
            else None
        )
        dup_rows = list(
            db.session.execute(
                select(DuplicateDetectionAttempt)
                .where(
                    (DuplicateDetectionAttempt.source_complaint_id == complaint.id)
                    | (DuplicateDetectionAttempt.matched_complaint_id == complaint.id)
                )
                .order_by(DuplicateDetectionAttempt.created_at.desc())
                .limit(10)
            )
            .scalars()
            .all()
        )
        data["duplicate_attempts"] = [
            {
                "id": d.id,
                "text_similarity_score": d.text_similarity_score,
                "geo_distance_meters": d.geo_distance_meters,
                "combined_score": d.combined_score,
                "flagged_as_duplicate": d.flagged_as_duplicate,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in dup_rows
        ]
        data["repair_evidence"] = [
            {
                **ev.to_dict(),
                "download_url": f"/api/v1/assignments/{ev.assignment_id}/evidence/{ev.id}/file",
            }
            for ev in complaint.repair_evidence
        ]
        if g.current_user.role == UserRole.ADMIN:
            related = find_related_complaints(complaint)
            combined_text = f"{complaint.title} {complaint.description}"
            conf_threshold = float(current_app.config.get("ML_CONFIDENCE_THRESHOLD", 0.60))
            data["related_complaints"] = related
            data["ml_classification"] = predict_complaint_category(
                combined_text, confidence_threshold=conf_threshold
            )
            data["priority_suggestion"] = suggest_complaint_priority(
                category=complaint.category,
                issue_type=complaint.issue_type,
                text=combined_text,
                nearby_related_count=len(related),
            )
    return success_response(data=data, message="Complaint details retrieved.")


@complaints_bp.get("/<string:complaint_code>/related")
@require_roles(UserRole.ADMIN)
def get_related_complaints_route(complaint_code: str):
    """Return nearby/similar complaints labeled as possible relationships for admin review."""
    complaint = get_complaint_by_code(complaint_code)
    related = find_related_complaints(complaint)
    return success_response(
        data=related,
        message="Related complaint candidates retrieved.",
        meta={"count": len(related)},
    )


@complaints_bp.post("/<string:complaint_code>/images")
@require_auth
def upload_complaint_image(complaint_code: str):
    """Upload a validated private image attachment to a complaint."""
    file_storage = request.files.get("image") or request.files.get("file")
    image_type = request.form.get("image_type", "citizen_report")
    caption = request.form.get("caption")
    image = add_complaint_image(
        user=g.current_user,
        complaint_code=complaint_code,
        file_storage=file_storage,
        image_type=image_type,
        caption=caption,
    )
    return success_response(
        data=image.to_dict(),
        message="Complaint image uploaded successfully.",
        status_code=201,
    )


@complaints_bp.get("/<string:complaint_code>/images/<int:image_id>/file")
@require_auth
def download_complaint_image(complaint_code: str, image_id: int):
    """Authorized private image retrieval (no unrestricted static file exposure)."""
    image, raw_bytes = get_authorized_complaint_image(g.current_user, complaint_code, image_id)
    return Response(raw_bytes, mimetype=image.mime_type)


@complaints_bp.post("/<string:complaint_code>/review")
@require_roles(UserRole.ADMIN)
def admin_review_complaint(complaint_code: str):
    """Admin approves or rejects a pending complaint."""
    payload = ReviewComplaintRequest.model_validate(request.get_json(silent=True) or {})
    complaint = review_complaint(g.current_user, complaint_code, payload)
    return success_response(
        data=complaint.to_dict(),
        message=f"Complaint {complaint.complaint_code} is now '{complaint.status}'.",
    )


@complaints_bp.post("/<string:complaint_code>/verify")
@require_roles(UserRole.ADMIN)
def admin_verify_work(complaint_code: str):
    """Admin verifies submitted repair work -> Resolved or Returned for Correction."""
    payload = VerifyWorkRequest.model_validate(request.get_json(silent=True) or {})
    complaint = verify_submitted_work(g.current_user, complaint_code, payload)
    return success_response(
        data=complaint.to_dict(),
        message=f"Complaint {complaint.complaint_code} transitioned to '{complaint.status}'.",
    )
