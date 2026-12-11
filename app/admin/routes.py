"""InfraGuard Administrator Command Center Blueprint.

All routes enforce @admin_required, CSRF protection, server-enforced lifecycle
transitions, transactional assignment locking, and immutable audit logging.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from flask import (
    Response,
    abort,
    current_app,
    flash,
    redirect,
    render_template,
    request,
    send_file,
    url_for,
)
from flask_login import current_user
from sqlalchemy import case, func, or_

from app.admin import admin_bp
from app.extensions import db
from app.models.complaint import (
    Complaint,
    ComplaintPhotograph,
    DuplicateComplaintMatch,
    ImageVerificationResult,
)
from app.models.constants import (
    ComplaintCategory,
    ComplaintStatus,
    PriorityLevel,
    UserRole,
)
from app.models.engagement import Notification
from app.models.system import AdministrativeAuditLog, ApplicationSetting, SupportInquiry
from app.models.user import PasswordResetToken, User, WorkerProfile
from app.models.workflow import (
    Assignment,
    MaintenanceProgressUpdate,
    RepairEvidence,
)
from app.services.admin_reports import build_safe_csv, build_summary_pdf
from app.services.audit import (
    create_notification,
    log_audit_event,
    notify_complaint_followers,
)
from app.services.duplicate_detector import (
    _is_drainage_category,
    find_nearby_related_issues,
)
from app.services.lifecycle import (
    InvalidTransitionError,
    UnauthorizedTransitionError,
    transition_complaint_status,
)
from app.services.pdf_report import generate_complaint_pdf
from app.services.stats import get_admin_dashboard_stats
from app.utils.decorators import admin_required
from ml.text_classifier.inference import ComplaintTextClassifier

WORKER_AVAILABILITY_STATES = ("Available", "Busy", "Off Duty", "Inactive")
ADMIN_EDITABLE_CATEGORIES = (
    "Pothole",
    "Road cracks",
    "Damaged road surface",
    "Other road hazard",
    "Blocked drain",
    "Overflowing drainage",
    "Broken drainage cover",
    "Waterlogging",
    "Other drainage problem",
) + ComplaintCategory.ALL


def _admin_unread_notifications() -> tuple[list[Notification], int]:
    items = (
        Notification.query.filter_by(recipient_id=current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(6)
        .all()
    )
    unread = Notification.query.filter_by(
        recipient_id=current_user.id, is_read=False
    ).count()
    return items, unread


def _active_assignment_count(worker_profile_id: int) -> int:
    return (
        db.session.query(func.count(Assignment.id))
        .filter(
            Assignment.worker_profile_id == worker_profile_id,
            Assignment.is_active.is_(True),
        )
        .scalar()
        or 0
    )


def _suggest_workers_for_complaint(complaint: Complaint) -> list[dict]:
    """Rank workers by specialization match, availability, workload capacity, and service zone."""
    workers = WorkerProfile.query.join(User).all()
    is_drain = _is_drainage_category(complaint.category)
    zone_low = (complaint.ward_or_zone or "").lower()

    ranked = []
    for wp in workers:
        active_tasks = _active_assignment_count(wp.id)
        spec_low = (wp.specialization or "").lower()
        spec_match = (
            ("drain" in spec_low or "manhole" in spec_low or "water" in spec_low)
            if is_drain
            else ("road" in spec_low or "asphalt" in spec_low or "general" in spec_low)
        )
        zone_match = bool(zone_low and zone_low in (wp.service_zone or "").lower())
        is_eligible = (
            wp.user.is_active_account
            and wp.availability_status == "Available"
            and active_tasks < wp.max_active_tasks
        )

        score = 0
        if is_eligible:
            score += 50
        if spec_match:
            score += 25
        if zone_match:
            score += 15
        score += max(0, (wp.max_active_tasks - active_tasks) * 3)

        ranked.append(
            {
                "profile": wp,
                "active_tasks": active_tasks,
                "spec_match": spec_match,
                "zone_match": zone_match,
                "is_eligible": is_eligible,
                "score": score,
            }
        )

    ranked.sort(key=lambda r: (-r["score"], r["active_tasks"]))
    return ranked


def _parse_date(val: str | None) -> datetime | None:
    if not val:
        return None
    try:
        return datetime.strptime(val.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


@admin_bp.context_processor
def _inject_admin_chrome():
    if current_user.is_authenticated and current_user.role == UserRole.ADMIN:
        notifs, unread = _admin_unread_notifications()
        pending_verify_count = (
            db.session.query(func.count(Complaint.id))
            .filter(Complaint.status == ComplaintStatus.AWAITING_VERIFICATION)
            .scalar()
            or 0
        )
        return {
            "admin_notifications": notifs,
            "admin_unread_count": unread,
            "pending_verify_badge": pending_verify_count,
        }
    return {
        "admin_notifications": [],
        "admin_unread_count": 0,
        "pending_verify_badge": 0,
    }


# ==========================================================================
# 1. OVERVIEW DASHBOARD
# ==========================================================================
@admin_bp.route("/dashboard")
@admin_required
def dashboard():
    stats = get_admin_dashboard_stats()
    recent_complaints = (
        Complaint.query.order_by(Complaint.created_at.desc()).limit(6).all()
    )
    urgent_complaints = (
        Complaint.query.filter(
            Complaint.priority.in_((PriorityLevel.CRITICAL, PriorityLevel.HIGH)),
            Complaint.status.in_(ComplaintStatus.ACTIVE_STATES),
        )
        .order_by(Complaint.created_at.desc())
        .limit(5)
        .all()
    )
    pending_verification = (
        Complaint.query.filter_by(status=ComplaintStatus.AWAITING_VERIFICATION)
        .order_by(Complaint.updated_at.desc())
        .limit(5)
        .all()
    )
    workers = WorkerProfile.query.join(User).order_by(WorkerProfile.availability_status.asc()).all()
    worker_workloads = [
        {"profile": wp, "active_tasks": _active_assignment_count(wp.id)} for wp in workers
    ]
    audit_logs = (
        AdministrativeAuditLog.query.order_by(AdministrativeAuditLog.created_at.desc())
        .limit(6)
        .all()
    )
    related_insights = find_nearby_related_issues()

    return render_template(
        "admin/dashboard.html",
        active_nav="overview",
        stats=stats,
        recent_complaints=recent_complaints,
        urgent_complaints=urgent_complaints,
        pending_verification=pending_verification,
        worker_workloads=worker_workloads,
        workers=workers,
        audit_logs=audit_logs,
        related_insights=related_insights,
    )


# ==========================================================================
# 2. COMPLAINT MANAGEMENT & DETAIL REVIEW
# ==========================================================================
@admin_bp.route("/complaints")
@admin_required
def complaints_list():
    q = (request.args.get("q") or "").strip()
    category = (request.args.get("category") or "all").strip()
    priority = (request.args.get("priority") or "all").strip()
    status = (request.args.get("status") or "all").strip()
    location = (request.args.get("location") or "").strip()
    worker_id = (request.args.get("worker_id") or "all").strip()
    has_duplicates = request.args.get("has_duplicates") == "1"
    ai_decision = (request.args.get("ai_decision") or "all").strip()
    date_from = _parse_date(request.args.get("date_from"))
    date_to = _parse_date(request.args.get("date_to"))
    sort = (request.args.get("sort") or "newest").strip()
    page = max(1, request.args.get("page", 1, type=int))

    query = Complaint.query

    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(
                Complaint.reference_code.ilike(like),
                Complaint.title.ilike(like),
                Complaint.description.ilike(like),
                Complaint.address_text.ilike(like),
            )
        )
    if category != "all":
        query = query.filter(Complaint.category == category)
    if priority != "all" and priority in PriorityLevel.ALL:
        query = query.filter(Complaint.priority == priority)
    if status != "all" and status in ComplaintStatus.ALL:
        query = query.filter(Complaint.status == status)
    if location:
        loc_like = f"%{location}%"
        query = query.filter(
            or_(
                Complaint.address_text.ilike(loc_like),
                Complaint.ward_or_zone.ilike(loc_like),
            )
        )
    if worker_id != "all" and worker_id.isdigit():
        query = query.join(Assignment, Assignment.complaint_id == Complaint.id).filter(
            Assignment.worker_profile_id == int(worker_id),
            Assignment.is_active.is_(True),
        )
    if has_duplicates:
        dup_ids = [
            row.source_complaint_id
            for row in DuplicateComplaintMatch.query.filter_by(resolution_status="flagged").all()
        ]
        query = query.filter(Complaint.id.in_(dup_ids)) if dup_ids else query.filter(db.false())
    if ai_decision != "all":
        query = (
            query.join(ComplaintPhotograph, ComplaintPhotograph.complaint_id == Complaint.id)
            .join(
                ImageVerificationResult,
                ImageVerificationResult.photograph_id == ComplaintPhotograph.id,
            )
            .filter(ImageVerificationResult.decision == ai_decision)
        )
    if date_from:
        query = query.filter(Complaint.created_at >= date_from)
    if date_to:
        query = query.filter(Complaint.created_at < date_to + timedelta(days=1))

    if sort == "oldest":
        query = query.order_by(Complaint.created_at.asc())
    elif sort == "priority":
        priority_order = case(
            (Complaint.priority == PriorityLevel.CRITICAL, 1),
            (Complaint.priority == PriorityLevel.HIGH, 2),
            (Complaint.priority == PriorityLevel.MEDIUM, 3),
            else_=4,
        )
        query = query.order_by(priority_order, Complaint.created_at.desc())
    elif sort == "status":
        query = query.order_by(Complaint.status.asc(), Complaint.created_at.desc())
    else:
        query = query.order_by(Complaint.created_at.desc())

    pagination = query.distinct().paginate(page=page, per_page=12, error_out=False)
    workers = WorkerProfile.query.join(User).all()
    categories = sorted(
        {
            row[0]
            for row in db.session.query(Complaint.category).distinct().all()
            if row[0]
        }
        | set(ADMIN_EDITABLE_CATEGORIES)
    )

    return render_template(
        "admin/complaints.html",
        active_nav="complaints",
        pagination=pagination,
        complaints=pagination.items,
        workers=workers,
        categories=categories,
        priorities=PriorityLevel.ALL,
        statuses=ComplaintStatus.ALL,
        filters=request.args,
    )


@admin_bp.route("/complaints/<int:complaint_id>")
@admin_required
def complaint_detail(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    text_clf = ComplaintTextClassifier(current_app.config.get("TEXT_MODEL_PATH"))
    text_suggestion = text_clf.predict(complaint.description)

    duplicate_matches = (
        DuplicateComplaintMatch.query.filter(
            or_(
                DuplicateComplaintMatch.source_complaint_id == complaint.id,
                DuplicateComplaintMatch.matched_complaint_id == complaint.id,
            )
        )
        .order_by(DuplicateComplaintMatch.similarity_score.desc())
        .all()
    )
    matched_map = {}
    for m in duplicate_matches:
        other_id = (
            m.matched_complaint_id
            if m.source_complaint_id == complaint.id
            else m.source_complaint_id
        )
        matched_map[m.id] = db.session.get(Complaint, other_id)

    active_assignment = Assignment.query.filter_by(
        complaint_id=complaint.id, is_active=True
    ).first()
    assignment_history = (
        Assignment.query.filter_by(complaint_id=complaint.id)
        .order_by(Assignment.assigned_at.desc())
        .all()
    )
    suggested_workers = _suggest_workers_for_complaint(complaint)

    return render_template(
        "admin/complaint_detail.html",
        active_nav="complaints",
        complaint=complaint,
        text_suggestion=text_suggestion,
        duplicate_matches=duplicate_matches,
        matched_map=matched_map,
        active_assignment=active_assignment,
        assignment_history=assignment_history,
        suggested_workers=suggested_workers,
        priorities=PriorityLevel.ALL,
        categories=sorted(set(ADMIN_EDITABLE_CATEGORIES)),
    )


@admin_bp.route("/complaints/<int:complaint_id>/approve", methods=["POST"])
@admin_required
def approve_complaint(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    priority = (request.form.get("priority") or complaint.priority).strip()
    category = (request.form.get("category") or complaint.category).strip()
    remarks = (request.form.get("remarks") or "Approved by administrator.").strip()[:500]

    if priority in PriorityLevel.ALL:
        complaint.priority = priority
    if category:
        complaint.category = category[:80]

    try:
        transition_complaint_status(
            complaint, ComplaintStatus.APPROVED, current_user, remarks=remarks, commit=False
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    notify_complaint_followers(
        complaint,
        title=f"Report {complaint.reference_code} Approved",
        message=f"Your complaint has been verified and approved (Priority: {complaint.priority}).",
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.complaint_approved",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Approved {complaint.reference_code} with priority={complaint.priority}, category={complaint.category}.",
        commit=False,
    )
    db.session.commit()
    flash(f"Complaint {complaint.reference_code} approved.", "success")
    return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))


@admin_bp.route("/complaints/<int:complaint_id>/reject", methods=["POST"])
@admin_required
def reject_complaint(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    reason = (request.form.get("reason") or "").strip()[:500]
    if len(reason) < 8:
        flash("A mandatory rejection reason (at least 8 characters) is required.", "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    try:
        transition_complaint_status(
            complaint, ComplaintStatus.REJECTED, current_user, remarks=reason, commit=False
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    create_notification(
        recipient_id=complaint.reporter_id,
        title=f"Report {complaint.reference_code} Rejected",
        message=f"Reason: {reason}",
        complaint_id=complaint.id,
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.complaint_rejected",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Rejected {complaint.reference_code}: {reason[:120]}",
        commit=False,
    )
    db.session.commit()
    flash(f"Complaint {complaint.reference_code} rejected.", "warning")
    return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))


@admin_bp.route("/complaints/<int:complaint_id>/request-info", methods=["POST"])
@admin_required
def request_complaint_info(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    remarks = (request.form.get("remarks") or "").strip()[:500]
    if len(remarks) < 8:
        flash("Please explain what additional information the citizen should provide.", "warning")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    try:
        transition_complaint_status(
            complaint,
            ComplaintStatus.INFORMATION_REQUIRED,
            current_user,
            remarks=remarks,
            commit=False,
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    create_notification(
        recipient_id=complaint.reporter_id,
        title=f"Information Requested: {complaint.reference_code}",
        message=remarks,
        complaint_id=complaint.id,
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.complaint_info_requested",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Requested info for {complaint.reference_code}.",
        commit=False,
    )
    db.session.commit()
    flash("Information request sent to the citizen.", "info")
    return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))


@admin_bp.route("/complaints/<int:complaint_id>/update-meta", methods=["POST"])
@admin_required
def update_complaint_meta(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    new_category = (request.form.get("category") or complaint.category).strip()[:80]
    new_priority = (request.form.get("priority") or complaint.priority).strip()

    changes = []
    if new_category and new_category != complaint.category:
        changes.append(f"category: {complaint.category} -> {new_category}")
        complaint.category = new_category
    if new_priority in PriorityLevel.ALL and new_priority != complaint.priority:
        changes.append(f"priority: {complaint.priority} -> {new_priority}")
        complaint.priority = new_priority

    if changes:
        log_audit_event(
            actor_id=current_user.id,
            action="admin.complaint_meta_updated",
            target_type="complaint",
            target_id=complaint.id,
            details=f"Updated {complaint.reference_code} ({', '.join(changes)}).",
            commit=False,
        )
        db.session.commit()
        flash("Complaint category/priority updated.", "success")
    else:
        flash("No changes detected.", "info")

    return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))


@admin_bp.route("/duplicates/<int:match_id>/resolve", methods=["POST"])
@admin_required
def resolve_duplicate_match(match_id: int):
    match = db.session.get(DuplicateComplaintMatch, match_id)
    if match is None:
        abort(404)

    decision = (request.form.get("decision") or "").strip().lower()
    if decision not in ("confirmed", "dismissed"):
        flash("Invalid duplicate resolution decision.", "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=match.source_complaint_id))

    match.resolution_status = decision
    log_audit_event(
        actor_id=current_user.id,
        action=f"admin.duplicate_{decision}",
        target_type="duplicate_match",
        target_id=match.id,
        details=f"Duplicate pair ({match.source_complaint_id}, {match.matched_complaint_id}) marked {decision}.",
        commit=False,
    )
    db.session.commit()
    flash(f"Duplicate match marked as {decision}.", "success")
    return redirect(url_for("admin.complaint_detail", complaint_id=match.source_complaint_id))


# ==========================================================================
# 3. WORKER MANAGEMENT
# ==========================================================================
@admin_bp.route("/workers")
@admin_required
def workers_list():
    workers = WorkerProfile.query.join(User).order_by(WorkerProfile.employee_code.asc()).all()
    rows = []
    for wp in workers:
        active_tasks = _active_assignment_count(wp.id)
        recent_completed = (
            Assignment.query.filter(
                Assignment.worker_profile_id == wp.id,
                Assignment.completed_at.isnot(None),
            )
            .order_by(Assignment.completed_at.desc())
            .limit(3)
            .all()
        )
        rows.append(
            {
                "profile": wp,
                "active_tasks": active_tasks,
                "recent_completed": recent_completed,
            }
        )
    return render_template(
        "admin/workers.html",
        active_nav="workers",
        worker_rows=rows,
        availability_states=WORKER_AVAILABILITY_STATES,
    )


@admin_bp.route("/workers/create", methods=["POST"])
@admin_required
def create_worker():
    """Provision a new field maintenance worker account (Admin-only)."""
    full_name = (request.form.get("full_name") or "").strip()[:120]
    email = (request.form.get("email") or "").strip().lower()[:180]
    employee_code = (request.form.get("employee_code") or "").strip().upper()[:40]
    specialization = (
        request.form.get("specialization") or "General Road & Drainage"
    ).strip()[:100]
    service_zone = (request.form.get("service_zone") or "Central District").strip()[:100]
    password = request.form.get("password") or ""
    try:
        max_tasks = max(1, min(20, int(request.form.get("max_active_tasks", "5"))))
    except ValueError:
        max_tasks = 5

    if (
        len(full_name) < 2
        or "@" not in email
        or len(employee_code) < 3
        or len(password) < 8
        or not re.search(r"[A-Za-z]", password)
        or not re.search(r"\d", password)
    ):
        flash(
            "Invalid worker details. Ensure name, email, employee code, and strong password (8+ chars with letters and numbers) are provided.",
            "danger",
        )
        return redirect(url_for("admin.workers_list"))

    if User.query.filter_by(email=email).first():
        flash("An account with that email address already exists.", "warning")
        return redirect(url_for("admin.workers_list"))

    if WorkerProfile.query.filter_by(employee_code=employee_code).first():
        flash("A worker with that employee code already exists.", "warning")
        return redirect(url_for("admin.workers_list"))

    worker_user = User(
        full_name=full_name,
        email=email,
        role=UserRole.WORKER,
        is_active_account=True,
    )
    worker_user.set_password(password)
    db.session.add(worker_user)
    db.session.flush()

    profile = WorkerProfile(
        user_id=worker_user.id,
        employee_code=employee_code,
        specialization=specialization,
        service_zone=service_zone,
        is_available=True,
        availability_status="Available",
        max_active_tasks=max_tasks,
    )
    db.session.add(profile)
    db.session.commit()

    log_audit_event(
        actor_id=current_user.id,
        action="admin.create_worker",
        target_type="user",
        target_id=worker_user.id,
        details=f"Provisioned worker {employee_code} in zone={service_zone} (max_tasks={max_tasks}).",
    )
    flash(f"Worker account {employee_code} created successfully.", "success")
    return redirect(url_for("admin.workers_list"))


@admin_bp.route("/workers/<int:worker_profile_id>/update", methods=["POST"])
@admin_required
def update_worker_profile(worker_profile_id: int):
    wp = db.session.get(WorkerProfile, worker_profile_id)
    if wp is None:
        abort(404)

    specialization = (request.form.get("specialization") or wp.specialization).strip()[:100]
    service_zone = (request.form.get("service_zone") or wp.service_zone).strip()[:100]
    availability = (request.form.get("availability_status") or wp.availability_status).strip()
    try:
        max_tasks = max(1, min(20, int(request.form.get("max_active_tasks", wp.max_active_tasks))))
    except ValueError:
        max_tasks = wp.max_active_tasks

    if availability not in WORKER_AVAILABILITY_STATES:
        flash("Invalid availability status.", "danger")
        return redirect(url_for("admin.workers_list"))

    wp.specialization = specialization
    wp.service_zone = service_zone
    wp.max_active_tasks = max_tasks
    wp.availability_status = availability
    wp.is_available = availability == "Available" and wp.user.is_active_account
    if availability == "Inactive":
        wp.user.is_active_account = False

    log_audit_event(
        actor_id=current_user.id,
        action="admin.update_worker_profile",
        target_type="worker_profile",
        target_id=wp.id,
        details=f"Updated {wp.employee_code}: status={availability}, zone={service_zone}, max_tasks={max_tasks}.",
        commit=False,
    )
    db.session.commit()
    flash(f"Worker profile {wp.employee_code} updated.", "success")
    return redirect(url_for("admin.workers_list"))


@admin_bp.route("/workers/<int:user_id>/toggle-active", methods=["POST"])
@admin_required
def toggle_worker_active(user_id: int):
    worker_user = User.query.filter_by(id=user_id, role=UserRole.WORKER).first()
    if worker_user is None:
        flash("Worker account not found.", "warning")
        return redirect(url_for("admin.workers_list"))

    worker_user.is_active_account = not worker_user.is_active_account
    if worker_user.worker_profile:
        if not worker_user.is_active_account:
            worker_user.worker_profile.availability_status = "Inactive"
            worker_user.worker_profile.is_available = False
        else:
            worker_user.worker_profile.availability_status = "Available"
            worker_user.worker_profile.is_available = True

    state = "activated" if worker_user.is_active_account else "deactivated"
    log_audit_event(
        actor_id=current_user.id,
        action="admin.toggle_worker_active",
        target_type="user",
        target_id=worker_user.id,
        details=f"Worker account {state}.",
        commit=False,
    )
    db.session.commit()
    flash(f"Worker account {state}.", "info")
    return redirect(url_for("admin.workers_list"))


@admin_bp.route("/workers/<int:user_id>/reset-credentials", methods=["POST"])
@admin_required
def reset_worker_credentials(user_id: int):
    """Issue a single-use expiring password reset token for a worker (never logs raw tokens)."""
    worker_user = User.query.filter_by(id=user_id, role=UserRole.WORKER).first()
    if worker_user is None:
        abort(404)

    now = datetime.now(timezone.utc)
    PasswordResetToken.query.filter_by(user_id=worker_user.id, used_at=None).update({"used_at": now})

    raw_token = secrets.token_urlsafe(32)
    ttl = int(current_app.config.get("PASSWORD_RESET_TOKEN_MINUTES", 30))
    db.session.add(
        PasswordResetToken(
            user_id=worker_user.id,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=now + timedelta(minutes=ttl),
        )
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.worker_credential_reset_issued",
        target_type="user",
        target_id=worker_user.id,
        details="Issued single-use expiring password reset token for worker.",
        commit=False,
    )
    db.session.commit()

    reset_url = url_for("auth.reset_password", token=raw_token, _external=True)
    if current_app.debug or current_app.testing:
        flash(
            f"Single-use reset link generated (expires in {ttl} min): {reset_url}",
            "info",
        )
    else:
        flash(f"Single-use password reset token issued for {worker_user.full_name}.", "success")
    return redirect(url_for("admin.workers_list"))


# ==========================================================================
# 4. ASSIGNMENT SYSTEM
# ==========================================================================
@admin_bp.route("/assignments")
@admin_required
def assignments_view():
    ready_complaints = (
        Complaint.query.filter(
            Complaint.status.in_((ComplaintStatus.APPROVED, ComplaintStatus.ASSIGNED))
        )
        .order_by(Complaint.created_at.desc())
        .all()
    )
    active_assignments = (
        Assignment.query.filter_by(is_active=True)
        .order_by(Assignment.assigned_at.desc())
        .all()
    )
    workers = WorkerProfile.query.join(User).all()
    return render_template(
        "admin/assignments.html",
        active_nav="assignments",
        ready_complaints=ready_complaints,
        active_assignments=active_assignments,
        workers=workers,
    )


@admin_bp.route("/complaints/<int:complaint_id>/assign", methods=["POST"])
@admin_required
def assign_worker(complaint_id: int):
    """Assign or reassign a worker transactionally with availability/capacity guard."""
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    try:
        worker_profile_id = int(request.form.get("worker_profile_id", "0"))
    except ValueError:
        worker_profile_id = 0

    wp = db.session.get(WorkerProfile, worker_profile_id)
    if wp is None:
        flash("Please select a valid worker.", "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    instructions = (request.form.get("instructions") or "").strip()[:1000]
    override_reason = (request.form.get("override_reason") or "").strip()[:300]
    active_tasks = _active_assignment_count(wp.id)

    # Enforce active & available check unless documented exception override is given
    if not wp.user.is_active_account or wp.availability_status == "Inactive":
        flash("Cannot assign work to an inactive worker account.", "danger")
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    if (wp.availability_status != "Available" or active_tasks >= wp.max_active_tasks) and len(override_reason) < 8:
        flash(
            f"Worker {wp.employee_code} is currently {wp.availability_status} "
            f"({active_tasks}/{wp.max_active_tasks} tasks). Provide a documented exception reason to override.",
            "warning",
        )
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    if complaint.status not in (
        ComplaintStatus.APPROVED,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.ACCEPTED,
    ):
        flash(
            f"Complaints in status '{complaint.status}' cannot be assigned directly. Approve the complaint first.",
            "danger",
        )
        return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    # Transactional reassignment: deactivate any prior active assignment to prevent conflicts
    prior_active = Assignment.query.filter_by(complaint_id=complaint.id, is_active=True).all()
    is_reassignment = len(prior_active) > 0
    for old_a in prior_active:
        old_a.is_active = False

    new_assignment = Assignment(
        complaint_id=complaint.id,
        worker_profile_id=wp.id,
        assigned_by_admin_id=current_user.id,
        instructions=instructions or "Inspect location, perform repair, and upload evidence.",
        is_active=True,
    )
    db.session.add(new_assignment)

    remark_text = f"Assigned to worker {wp.employee_code}."
    if override_reason:
        remark_text += f" Documented override: {override_reason}"

    if complaint.status != ComplaintStatus.ASSIGNED:
        try:
            transition_complaint_status(
                complaint,
                ComplaintStatus.ASSIGNED,
                current_user,
                remarks=remark_text,
                commit=False,
            )
        except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
            db.session.rollback()
            flash(str(exc), "danger")
            return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))

    # Notify both worker and citizen
    create_notification(
        recipient_id=wp.user_id,
        title=f"New Assignment: {complaint.reference_code}",
        message=f"Assigned {complaint.category} at {complaint.address_text} (Priority: {complaint.priority}).",
        complaint_id=complaint.id,
        notification_type="assignment",
        commit=False,
    )
    notify_complaint_followers(
        complaint,
        title=f"Crew Assigned: {complaint.reference_code}",
        message="A field maintenance crew has been assigned to this report.",
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.complaint_reassigned" if is_reassignment else "admin.complaint_assigned",
        target_type="complaint",
        target_id=complaint.id,
        details=remark_text,
        commit=False,
    )
    db.session.commit()
    flash(f"Assigned {complaint.reference_code} to {wp.user.full_name} ({wp.employee_code}).", "success")
    return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))


# ==========================================================================
# 5. REPAIR VERIFICATION QUEUE
# ==========================================================================
@admin_bp.route("/verification")
@admin_required
def verification_queue():
    queue = (
        Complaint.query.filter_by(status=ComplaintStatus.AWAITING_VERIFICATION)
        .order_by(Complaint.updated_at.asc())
        .all()
    )
    return render_template(
        "admin/verification_queue.html",
        active_nav="verification",
        queue=queue,
    )


@admin_bp.route("/verification/<int:complaint_id>")
@admin_required
def verification_detail(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    evidence_list = (
        RepairEvidence.query.filter_by(complaint_id=complaint.id)
        .order_by(RepairEvidence.uploaded_at.desc())
        .all()
    )
    progress_updates = (
        MaintenanceProgressUpdate.query.filter_by(complaint_id=complaint.id)
        .order_by(MaintenanceProgressUpdate.created_at.desc())
        .all()
    )
    active_assignment = (
        Assignment.query.filter_by(complaint_id=complaint.id)
        .order_by(Assignment.assigned_at.desc())
        .first()
    )
    return render_template(
        "admin/verification_detail.html",
        active_nav="verification",
        complaint=complaint,
        evidence_list=evidence_list,
        progress_updates=progress_updates,
        assignment=active_assignment,
    )


@admin_bp.route("/verification/<int:complaint_id>/approve", methods=["POST"])
@admin_required
def approve_repair_verification(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    remarks = (request.form.get("remarks") or "Repair evidence verified and approved.").strip()[:500]
    now = datetime.now(timezone.utc)

    try:
        transition_complaint_status(
            complaint, ComplaintStatus.RESOLVED, current_user, remarks=remarks, commit=False
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("admin.verification_detail", complaint_id=complaint.id))

    for ev in RepairEvidence.query.filter_by(complaint_id=complaint.id).all():
        ev.verification_status = "approved"
        ev.verified_by_admin_id = current_user.id
        ev.verification_remarks = remarks
        ev.verified_at = now

    active_assignments = Assignment.query.filter_by(
        complaint_id=complaint.id, is_active=True
    ).all()
    for a in active_assignments:
        a.is_active = False
        a.completed_at = now
        if a.worker_profile:
            a.worker_profile.completed_tasks_count = (a.worker_profile.completed_tasks_count or 0) + 1
            create_notification(
                recipient_id=a.worker_profile.user_id,
                title=f"Repair Approved: {complaint.reference_code}",
                message="Administrator verified your repair evidence and marked the task Resolved.",
                complaint_id=complaint.id,
                commit=False,
            )

    notify_complaint_followers(
        complaint,
        title=f"Report {complaint.reference_code} Resolved",
        message="This reported issue has been repaired and verified by an administrator.",
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="admin.repair_verified_resolved",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Verified repair evidence and resolved {complaint.reference_code}.",
        commit=False,
    )
    db.session.commit()
    flash(f"Complaint {complaint.reference_code} verified and marked Resolved.", "success")
    return redirect(url_for("admin.verification_queue"))


@admin_bp.route("/verification/<int:complaint_id>/return", methods=["POST"])
@admin_required
def return_repair_for_correction(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)

    remarks = (request.form.get("remarks") or "").strip()[:500]
    if len(remarks) < 8:
        flash("Explanatory remarks (at least 8 characters) are mandatory when returning a task.", "danger")
        return redirect(url_for("admin.verification_detail", complaint_id=complaint.id))

    try:
        transition_complaint_status(
            complaint,
            ComplaintStatus.RETURNED_FOR_CORRECTION,
            current_user,
            remarks=remarks,
            commit=False,
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("admin.verification_detail", complaint_id=complaint.id))

    for ev in RepairEvidence.query.filter_by(
        complaint_id=complaint.id, verification_status="pending"
    ).all():
        ev.verification_status = "returned"
        ev.verified_by_admin_id = current_user.id
        ev.verification_remarks = remarks

    active_a = Assignment.query.filter_by(complaint_id=complaint.id, is_active=True).first()
    if active_a and active_a.worker_profile:
        create_notification(
            recipient_id=active_a.worker_profile.user_id,
            title=f"Correction Requested: {complaint.reference_code}",
            message=f"Administrator remarks: {remarks}",
            complaint_id=complaint.id,
            commit=False,
        )

    log_audit_event(
        actor_id=current_user.id,
        action="admin.repair_returned_for_correction",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Returned {complaint.reference_code} for correction: {remarks[:120]}",
        commit=False,
    )
    db.session.commit()
    flash(f"Task {complaint.reference_code} returned to field crew for correction.", "warning")
    return redirect(url_for("admin.verification_queue"))


# ==========================================================================
# 6. ADMIN ISSUE MAP
# ==========================================================================
@admin_bp.route("/map")
@admin_required
def admin_issue_map():
    complaints = Complaint.query.order_by(Complaint.created_at.desc()).limit(200).all()
    markers = [
        {
            "id": c.id,
            "reference_code": c.reference_code,
            "title": c.title,
            "category": c.category,
            "priority": c.priority,
            "status": c.status,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "address_text": c.address_text,
            "detail_url": url_for("admin.complaint_detail", complaint_id=c.id),
        }
        for c in complaints
    ]
    return render_template(
        "admin/issue_map.html",
        active_nav="map",
        markers=markers,
    )


# ==========================================================================
# 7. ANALYTICS (CHART.JS + ACCESSIBLE TABLES)
# ==========================================================================
@admin_bp.route("/analytics")
@admin_required
def analytics():
    date_from = _parse_date(request.args.get("date_from"))
    date_to = _parse_date(request.args.get("date_to"))

    query = Complaint.query
    if date_from:
        query = query.filter(Complaint.created_at >= date_from)
    if date_to:
        query = query.filter(Complaint.created_at < date_to + timedelta(days=1))

    rows = query.order_by(Complaint.created_at.asc()).all()
    stats = get_admin_dashboard_stats()

    status_counts = Counter(c.status for c in rows)
    road_count = sum(1 for c in rows if not _is_drainage_category(c.category))
    drainage_count = sum(1 for c in rows if _is_drainage_category(c.category))

    monthly_buckets: dict[str, int] = defaultdict(int)
    for c in rows:
        if c.created_at:
            monthly_buckets[c.created_at.strftime("%Y-%m")] += 1
    monthly_labels = sorted(monthly_buckets.keys())
    monthly_values = [monthly_buckets[m] for m in monthly_labels]

    workers = WorkerProfile.query.join(User).all()
    worker_labels = [wp.employee_code for wp in workers]
    worker_active = [_active_assignment_count(wp.id) for wp in workers]
    worker_completed = [wp.completed_tasks_count or 0 for wp in workers]

    related_insights = find_nearby_related_issues()

    chart_data = {
        "status_labels": list(status_counts.keys()),
        "status_values": list(status_counts.values()),
        "domain_labels": ["Road Maintenance", "Drainage Maintenance"],
        "domain_values": [road_count, drainage_count],
        "monthly_labels": monthly_labels,
        "monthly_values": monthly_values,
        "worker_labels": worker_labels,
        "worker_active": worker_active,
        "worker_completed": worker_completed,
    }

    return render_template(
        "admin/analytics.html",
        active_nav="analytics",
        stats=stats,
        total_filtered=len(rows),
        chart_data=chart_data,
        status_counts=status_counts,
        related_insights=related_insights,
        date_from=request.args.get("date_from", ""),
        date_to=request.args.get("date_to", ""),
    )


# ==========================================================================
# 8. REPORTS (PROTECTED PDF & FORMULA-SAFE CSV EXPORTS)
# ==========================================================================
@admin_bp.route("/reports")
@admin_required
def reports_hub():
    recent_complaints = Complaint.query.order_by(Complaint.created_at.desc()).limit(20).all()
    return render_template(
        "admin/reports.html",
        active_nav="reports",
        recent_complaints=recent_complaints,
    )


@admin_bp.route("/reports/complaint/<int:complaint_id>/pdf")
@admin_required
def export_single_complaint_pdf(complaint_id: int):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None:
        abort(404)
    pdf_bytes = generate_complaint_pdf(complaint)
    log_audit_event(
        actor_id=current_user.id,
        action="admin.export_complaint_pdf",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Exported PDF for {complaint.reference_code}.",
    )
    return send_file(
        pdf_bytes,
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"{complaint.reference_code}-admin.pdf",
    )


@admin_bp.route("/reports/export")
@admin_required
def export_report():
    report_type = (request.args.get("type") or "complaints").strip().lower()
    fmt = (request.args.get("format") or "csv").strip().lower()
    date_from = _parse_date(request.args.get("date_from"))
    date_to = _parse_date(request.args.get("date_to"))

    c_query = Complaint.query
    if date_from:
        c_query = c_query.filter(Complaint.created_at >= date_from)
    if date_to:
        c_query = c_query.filter(Complaint.created_at < date_to + timedelta(days=1))

    if report_type == "assignments":
        title = "InfraGuard Worker Assignments Report"
        headers = ["Assignment ID", "Complaint Ref", "Worker Code", "Status", "Active", "Assigned At"]
        rows = [
            [
                a.id,
                a.complaint.reference_code if a.complaint else "",
                a.worker_profile.employee_code if a.worker_profile else "",
                a.complaint.status if a.complaint else "",
                "Yes" if a.is_active else "No",
                a.assigned_at.strftime("%Y-%m-%d %H:%M") if a.assigned_at else "",
            ]
            for a in Assignment.query.order_by(Assignment.assigned_at.desc()).all()
        ]
    elif report_type == "maintenance":
        title = "InfraGuard Maintenance Progress History"
        headers = ["Update ID", "Complaint Ref", "Summary", "Percent Complete", "Logged At"]
        rows = [
            [
                u.id,
                u.complaint.reference_code if u.complaint else "",
                u.update_summary,
                f"{u.percent_complete}%",
                u.created_at.strftime("%Y-%m-%d %H:%M") if u.created_at else "",
            ]
            for u in MaintenanceProgressUpdate.query.order_by(
                MaintenanceProgressUpdate.created_at.desc()
            ).all()
        ]
    elif report_type == "categories":
        title = "InfraGuard Category Statistics Report"
        headers = ["Category", "Total", "Resolved", "Active / Pending"]
        all_c = c_query.all()
        cat_groups: dict[str, list[Complaint]] = defaultdict(list)
        for c in all_c:
            cat_groups[c.category].append(c)
        rows = [
            [
                cat,
                len(items),
                sum(1 for x in items if x.status == ComplaintStatus.RESOLVED),
                sum(1 for x in items if x.status in ComplaintStatus.ACTIVE_STATES),
            ]
            for cat, items in sorted(cat_groups.items())
        ]
    elif report_type == "resolved_pending":
        title = "InfraGuard Resolved & Pending Complaints"
        headers = ["Reference", "Title", "Category", "Priority", "Status", "Zone", "Submitted"]
        rows = [
            [
                c.reference_code,
                c.title,
                c.category,
                c.priority,
                c.status,
                c.ward_or_zone or "",
                c.created_at.strftime("%Y-%m-%d") if c.created_at else "",
            ]
            for c in c_query.filter(
                Complaint.status.in_(
                    (ComplaintStatus.RESOLVED, ComplaintStatus.PENDING_REVIEW)
                )
            )
            .order_by(Complaint.status.asc(), Complaint.created_at.desc())
            .all()
        ]
    else:
        title = "InfraGuard Complaints Summary Report"
        headers = ["Reference", "Title", "Category", "Priority", "Status", "Zone", "Submitted"]
        rows = [
            [
                c.reference_code,
                c.title,
                c.category,
                c.priority,
                c.status,
                c.ward_or_zone or "",
                c.created_at.strftime("%Y-%m-%d") if c.created_at else "",
            ]
            for c in c_query.order_by(Complaint.created_at.desc()).all()
        ]

    log_audit_event(
        actor_id=current_user.id,
        action="admin.report_exported",
        target_type="report",
        target_id=f"{report_type}.{fmt}",
        details=f"Exported {len(rows)} rows ({report_type}, format={fmt}).",
    )

    if fmt == "pdf":
        pdf_buf = build_summary_pdf(
            title=title,
            subtitle=f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} — {len(rows)} records",
            headers=headers,
            rows=rows,
        )
        return send_file(
            pdf_buf,
            mimetype="application/pdf",
            as_attachment=True,
            download_name=f"infraguard-{report_type}.pdf",
        )

    csv_bytes = build_safe_csv(headers, rows)
    return Response(
        csv_bytes,
        mimetype="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="infraguard-{report_type}.csv"',
            "Cache-Control": "private, no-store",
        },
    )


# ==========================================================================
# 9. AUDIT LOGS
# ==========================================================================
@admin_bp.route("/audit-logs")
@admin_required
def audit_logs_view():
    action_filter = (request.args.get("action") or "").strip()
    page = max(1, request.args.get("page", 1, type=int))

    query = AdministrativeAuditLog.query
    if action_filter:
        query = query.filter(AdministrativeAuditLog.action.ilike(f"%{action_filter}%"))

    pagination = query.order_by(AdministrativeAuditLog.created_at.desc()).paginate(
        page=page, per_page=20, error_out=False
    )
    return render_template(
        "admin/audit_logs.html",
        active_nav="audit_logs",
        pagination=pagination,
        logs=pagination.items,
        action_filter=action_filter,
    )


# ==========================================================================
# 10. APPLICATION SETTINGS
# ==========================================================================
@admin_bp.route("/settings", methods=["GET", "POST"])
@admin_required
def settings_view():
    if request.method == "POST":
        updated = 0
        for setting in ApplicationSetting.query.all():
            field_name = f"setting_{setting.setting_key}"
            if field_name in request.form:
                new_val = (request.form.get(field_name) or "").strip()[:500]
                if new_val != setting.setting_value:
                    setting.setting_value = new_val
                    setting.updated_by_id = current_user.id
                    updated += 1
        if updated:
            log_audit_event(
                actor_id=current_user.id,
                action="admin.settings_updated",
                target_type="application_settings",
                target_id=str(updated),
                details=f"Updated {updated} operational setting(s).",
                commit=False,
            )
            db.session.commit()
            flash(f"Saved {updated} configuration setting(s).", "success")
        else:
            flash("No configuration changes detected.", "info")
        return redirect(url_for("admin.settings_view"))

    settings = ApplicationSetting.query.order_by(ApplicationSetting.setting_key.asc()).all()
    inquiries = SupportInquiry.query.order_by(SupportInquiry.created_at.desc()).limit(25).all()
    return render_template(
        "admin/settings.html",
        active_nav="settings",
        settings=settings,
        inquiries=inquiries,
    )
