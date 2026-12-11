"""Complete Field Maintenance Worker Blueprint.

Mobile-first outdoor field workflow:
- Strict @worker_required + assignment-level authorization (can_access_assignment)
- Zero citizen contact PII exposed (no citizen name, email, or phone)
- Server-enforced lifecycle: Assigned -> Accepted -> In Progress -> Awaiting Verification
- Before-repair and After-repair evidence requirement before final submission
- Returned-task handling preserving all previous evidence & history
- Filterable completed work history & permitted availability controls
"""

from __future__ import annotations

from datetime import date, datetime, timezone

from flask import abort, flash, jsonify, redirect, render_template, request, url_for
from flask_login import current_user
from sqlalchemy import or_

from app.extensions import db
from app.models.complaint import Complaint
from app.models.constants import ComplaintStatus, UserRole
from app.models.engagement import Notification
from app.models.user import User
from app.models.workflow import (
    Assignment,
    ComplaintStatusHistory,
    MaintenanceProgressUpdate,
    RepairEvidence,
)
from app.services.audit import (
    create_notification,
    log_audit_event,
    notify_complaint_followers,
)
from app.services.evidence_storage import validate_and_store_repair_evidence
from app.services.image_verification import ImageValidationError
from app.services.lifecycle import (
    InvalidTransitionError,
    UnauthorizedTransitionError,
    transition_complaint_status,
)
from app.services.stats import get_worker_dashboard_stats
from app.utils.decorators import worker_required
from app.utils.permissions import can_access_assignment
from app.worker import worker_bp

WORKER_PERMITTED_AVAILABILITY = ("Available", "Busy", "Off Duty")


def _notify_admins(title: str, message: str, complaint_id: int) -> None:
    admins = User.query.filter_by(role=UserRole.ADMIN, is_active_account=True).all()
    for admin_user in admins:
        create_notification(
            recipient_id=admin_user.id,
            title=title,
            message=message,
            complaint_id=complaint_id,
            notification_type="worker_update",
            commit=False,
        )


def _get_authorized_assignment(assignment_id: int) -> Assignment:
    assignment = db.session.get(Assignment, assignment_id)
    if assignment is None or not can_access_assignment(current_user, assignment):
        abort(403)
    return assignment


# ==========================================================================
# 1. WORKER HOME DASHBOARD
# ==========================================================================
@worker_bp.route("/dashboard")
@worker_required
def dashboard():
    profile = current_user.worker_profile
    stats = (
        get_worker_dashboard_stats(profile.id)
        if profile
        else {
            "assigned_tasks": 0,
            "active_maintenance": 0,
            "awaiting_verification": 0,
            "completed_tasks": 0,
            "active_assignments": 0,
            "completed_assignments": 0,
        }
    )
    active_assignments = (
        Assignment.query.filter_by(worker_profile_id=profile.id, is_active=True)
        .order_by(Assignment.assigned_at.desc())
        .all()
        if profile
        else []
    )
    returned_assignments = [
        a
        for a in active_assignments
        if a.complaint and a.complaint.status == ComplaintStatus.RETURNED_FOR_CORRECTION
    ]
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
        "worker/dashboard.html",
        profile=profile,
        stats=stats,
        assignments=active_assignments,
        returned_assignments=returned_assignments,
        notifications=notifications,
        unread_count=unread_count,
        permitted_states=WORKER_PERMITTED_AVAILABILITY,
    )


@worker_bp.route("/notifications/read-all", methods=["POST"])
@worker_required
def mark_notifications_read():
    Notification.query.filter_by(recipient_id=current_user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    flash("All notifications marked as read.", "info")
    return redirect(url_for("worker.dashboard"))


# ==========================================================================
# 2. TASK DETAILS (ZERO CITIZEN PII)
# ==========================================================================
@worker_bp.route("/tasks/<int:assignment_id>")
@worker_required
def task_detail(assignment_id: int):
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint

    # Strictly PII-free operational payload (never exposes citizen name/email/phone)
    safe_issue = {
        "reference_code": complaint.reference_code,
        "title": complaint.title,
        "description": complaint.description,
        "category": complaint.category,
        "priority": complaint.priority,
        "status": complaint.status,
        "address_text": complaint.address_text,
        "ward_or_zone": complaint.ward_or_zone or "General Zone",
        "latitude": complaint.latitude,
        "longitude": complaint.longitude,
        "photo_ids": [p.id for p in complaint.photographs],
    }

    updates = (
        MaintenanceProgressUpdate.query.filter_by(complaint_id=complaint.id)
        .order_by(MaintenanceProgressUpdate.created_at.desc())
        .all()
    )
    all_evidence = (
        RepairEvidence.query.filter_by(complaint_id=complaint.id)
        .order_by(RepairEvidence.uploaded_at.desc())
        .all()
    )
    before_evidence = [e for e in all_evidence if e.evidence_type == "before"]
    after_evidence = [e for e in all_evidence if e.evidence_type == "after"]
    progress_evidence = [e for e in all_evidence if e.evidence_type == "progress"]

    # Correction remarks when returned by administrator
    correction_remarks = None
    if complaint.status == ComplaintStatus.RETURNED_FOR_CORRECTION:
        latest_return = (
            ComplaintStatusHistory.query.filter_by(
                complaint_id=complaint.id,
                new_status=ComplaintStatus.RETURNED_FOR_CORRECTION,
            )
            .order_by(ComplaintStatusHistory.created_at.desc())
            .first()
        )
        correction_remarks = (
            latest_return.remarks
            if latest_return and latest_return.remarks
            else "Administrator requested additional repair work or clearer completion evidence."
        )

    has_before_pending = any(
        e.evidence_type == "before" and e.verification_status == "pending"
        for e in all_evidence
    ) or len(before_evidence) > 0
    has_after_pending = any(
        e.evidence_type == "after" and e.verification_status == "pending"
        for e in all_evidence
    )

    return render_template(
        "worker/task_detail.html",
        assignment=assignment,
        issue=safe_issue,
        updates=updates,
        before_evidence=before_evidence,
        after_evidence=after_evidence,
        progress_evidence=progress_evidence,
        correction_remarks=correction_remarks,
        can_submit_completion=(has_before_pending and has_after_pending),
    )


# ==========================================================================
# 3. SERVER-ENFORCED MAINTENANCE WORKFLOW ACTIONS
# ==========================================================================
@worker_bp.route("/tasks/<int:assignment_id>/accept", methods=["POST"])
@worker_required
def accept_task(assignment_id: int):
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint

    try:
        transition_complaint_status(
            complaint,
            ComplaintStatus.ACCEPTED,
            current_user,
            remarks="Field worker accepted assignment.",
            commit=False,
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    assignment.accepted_at = datetime.now(timezone.utc)
    notify_complaint_followers(
        complaint,
        title=f"Crew Accepted {complaint.reference_code}",
        message="A maintenance crew has accepted this reported issue and is preparing to respond.",
        commit=False,
    )
    _notify_admins(
        title=f"Task Accepted: {complaint.reference_code}",
        message=f"Worker {current_user.worker_profile.employee_code} accepted the assignment.",
        complaint_id=complaint.id,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="worker.task_accepted",
        target_type="assignment",
        target_id=assignment.id,
        details=f"Accepted {complaint.reference_code}.",
        commit=False,
    )
    db.session.commit()
    flash("Task accepted. Tap 'Start Work' once you arrive at the site.", "success")
    return redirect(url_for("worker.task_detail", assignment_id=assignment.id))


@worker_bp.route("/tasks/<int:assignment_id>/start", methods=["POST"])
@worker_required
def start_work(assignment_id: int):
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint

    try:
        transition_complaint_status(
            complaint,
            ComplaintStatus.IN_PROGRESS,
            current_user,
            remarks="Field maintenance work started on site.",
            commit=False,
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    if assignment.started_at is None:
        assignment.started_at = datetime.now(timezone.utc)

    notify_complaint_followers(
        complaint,
        title=f"Repair In Progress: {complaint.reference_code}",
        message="Maintenance work has started at the reported location.",
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="worker.work_started",
        target_type="assignment",
        target_id=assignment.id,
        details=f"Started work on {complaint.reference_code}.",
        commit=False,
    )
    db.session.commit()
    flash("Work started! Upload before/after photos and progress updates as you repair.", "success")
    return redirect(url_for("worker.task_detail", assignment_id=assignment.id))


@worker_bp.route("/tasks/<int:assignment_id>/progress", methods=["POST"])
@worker_required
def add_task_progress(assignment_id: int):
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint

    if complaint.status not in (
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.RETURNED_FOR_CORRECTION,
    ):
        flash("Progress updates can only be logged while work is In Progress.", "warning")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    summary = (request.form.get("update_summary") or "").strip()[:200]
    details = (request.form.get("details") or "").strip()[:1000]
    is_delay = request.form.get("is_delay") == "1"
    est_date_raw = (request.form.get("estimated_completion_date") or "").strip()

    raw_pct = (request.form.get("percent_complete") or "").strip()
    if raw_pct == "":
        percent = 0
    else:
        try:
            percent = int(raw_pct)
        except ValueError:
            percent = -1

    est_date: date | None = None
    if est_date_raw:
        try:
            est_date = datetime.strptime(est_date_raw, "%Y-%m-%d").date()
        except ValueError:
            flash("Invalid estimated completion date format.", "warning")
            return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    if len(summary) < 3 or percent < 0 or percent > 100:
        flash("Please enter maintenance notes (at least 3 characters) and a valid percentage (0–100).", "warning")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    # Optional additional progress photograph
    extra_photo = request.files.get("progress_photo")
    if extra_photo and extra_photo.filename:
        try:
            validate_and_store_repair_evidence(
                extra_photo,
                complaint_id=complaint.id,
                assignment_id=assignment.id,
                worker_user_id=current_user.id,
                evidence_type="progress",
                caption=summary,
            )
        except ImageValidationError as exc:
            flash(f"Progress photo could not be saved: {exc}", "warning")

    entry = MaintenanceProgressUpdate(
        complaint_id=complaint.id,
        assignment_id=assignment.id,
        worker_user_id=current_user.id,
        update_summary=f"[Delay] {summary}" if is_delay else summary,
        details=details or None,
        percent_complete=percent,
        is_delay=is_delay,
        estimated_completion_date=est_date,
    )
    db.session.add(entry)

    if is_delay:
        _notify_admins(
            title=f"Delay Reported: {complaint.reference_code}",
            message=f"{summary}" + (f" (Est. completion: {est_date})" if est_date else ""),
            complaint_id=complaint.id,
        )
        create_notification(
            recipient_id=complaint.reporter_id,
            title=f"Schedule Update: {complaint.reference_code}",
            message="The maintenance crew reported a temporary delay and updated the repair schedule.",
            complaint_id=complaint.id,
            commit=False,
        )
    else:
        create_notification(
            recipient_id=complaint.reporter_id,
            title=f"Progress Update: {complaint.reference_code}",
            message=f"{summary} ({percent}% complete).",
            complaint_id=complaint.id,
            commit=False,
        )

    log_audit_event(
        actor_id=current_user.id,
        action="worker.delay_reported" if is_delay else "worker.task_progress_added",
        target_type="assignment",
        target_id=assignment.id,
        details=f"{'Delay' if is_delay else 'Progress'} logged ({percent}%).",
        commit=False,
    )
    db.session.commit()
    flash("Delay report logged and administrator notified." if is_delay else "Progress update saved.", "success")
    return redirect(url_for("worker.task_detail", assignment_id=assignment.id))


@worker_bp.route("/tasks/<int:assignment_id>/evidence/upload", methods=["POST"])
@worker_required
def upload_evidence(assignment_id: int):
    """Upload before-repair, after-repair, or progress evidence (AJAX or standard POST)."""
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint
    wants_json = request.headers.get("X-Requested-With") == "XMLHttpRequest" or (
        request.accept_mimetypes.best == "application/json"
    )

    if complaint.status not in (
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.RETURNED_FOR_CORRECTION,
    ):
        msg = "Evidence can only be uploaded while work is In Progress or Returned for Correction."
        if wants_json:
            return jsonify({"ok": False, "error": msg}), 400
        flash(msg, "warning")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    evidence_type = (request.form.get("evidence_type") or "after").strip().lower()
    caption = (request.form.get("caption") or "").strip()[:255]
    file_obj = request.files.get("photo")

    try:
        ev = validate_and_store_repair_evidence(
            file_obj,
            complaint_id=complaint.id,
            assignment_id=assignment.id,
            worker_user_id=current_user.id,
            evidence_type=evidence_type,
            caption=caption,
        )
    except ImageValidationError as exc:
        if wants_json:
            return jsonify({"ok": False, "error": str(exc)}), 400
        flash(str(exc), "danger")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    log_audit_event(
        actor_id=current_user.id,
        action="worker.evidence_uploaded",
        target_type="repair_evidence",
        target_id=ev.id,
        details=f"Uploaded {evidence_type} evidence for {complaint.reference_code}.",
    )

    if wants_json:
        return jsonify(
            {
                "ok": True,
                "evidence_id": ev.id,
                "evidence_type": ev.evidence_type,
                "url": url_for("public.serve_repair_evidence", evidence_id=ev.id),
                "caption": ev.caption or "",
            }
        )

    flash(f"{evidence_type.capitalize()}-repair photograph uploaded securely.", "success")
    return redirect(url_for("worker.task_detail", assignment_id=assignment.id))


@worker_bp.route("/tasks/<int:assignment_id>/submit-completion", methods=["POST"])
@worker_required
def submit_completed_work(assignment_id: int):
    """Submit completed work for admin verification (requires before + after evidence)."""
    assignment = _get_authorized_assignment(assignment_id)
    complaint = assignment.complaint

    if complaint.status not in (
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.RETURNED_FOR_CORRECTION,
    ):
        flash(
            f"Cannot submit completion from status '{complaint.status}'. Start work first.",
            "danger",
        )
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    completion_notes = (request.form.get("completion_notes") or "").strip()[:1000]
    if len(completion_notes) < 5:
        flash("Please enter brief completion notes (at least 5 characters).", "warning")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    all_ev = RepairEvidence.query.filter_by(complaint_id=complaint.id).all()
    has_before = any(e.evidence_type == "before" for e in all_ev)
    has_pending_after = any(
        e.evidence_type == "after" and e.verification_status == "pending"
        for e in all_ev
    )

    if not has_before or not has_pending_after:
        flash(
            "Both a before-repair photograph and a current after-repair photograph are required before submitting completed work.",
            "danger",
        )
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    try:
        transition_complaint_status(
            complaint,
            ComplaintStatus.AWAITING_VERIFICATION,
            current_user,
            remarks=completion_notes,
            commit=False,
        )
    except (InvalidTransitionError, UnauthorizedTransitionError) as exc:
        db.session.rollback()
        flash(str(exc), "danger")
        return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    db.session.add(
        MaintenanceProgressUpdate(
            complaint_id=complaint.id,
            assignment_id=assignment.id,
            worker_user_id=current_user.id,
            update_summary="Completed repair submitted for administrator verification",
            details=completion_notes,
            percent_complete=100,
        )
    )
    _notify_admins(
        title=f"Verification Needed: {complaint.reference_code}",
        message=f"Worker {current_user.worker_profile.employee_code} uploaded repair evidence and submitted completed work.",
        complaint_id=complaint.id,
    )
    notify_complaint_followers(
        complaint,
        title=f"Repair Awaiting Verification: {complaint.reference_code}",
        message="Field repair work has been completed and is awaiting administrator verification.",
        commit=False,
    )
    log_audit_event(
        actor_id=current_user.id,
        action="worker.completion_submitted",
        target_type="complaint",
        target_id=complaint.id,
        details=f"Submitted {complaint.reference_code} for administrator verification.",
        commit=False,
    )
    db.session.commit()
    flash("Completed work submitted! An administrator will verify your evidence before closing the report.", "success")
    return redirect(url_for("worker.dashboard"))


# ==========================================================================
# 4. WORK HISTORY (FILTERABLE COMPLETED ASSIGNMENTS)
# ==========================================================================
@worker_bp.route("/history")
@worker_required
def work_history():
    profile = current_user.worker_profile
    q = (request.args.get("q") or "").strip()
    category = (request.args.get("category") or "all").strip()

    if profile is None:
        return render_template("worker/history.html", records=[], q=q, category=category, categories=[])

    query = (
        Assignment.query.join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == profile.id,
            or_(
                Assignment.completed_at.isnot(None),
                Complaint.status == ComplaintStatus.RESOLVED,
            ),
        )
    )
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(
                Complaint.reference_code.ilike(like),
                Complaint.title.ilike(like),
                Complaint.address_text.ilike(like),
            )
        )
    if category != "all":
        query = query.filter(Complaint.category == category)

    records = query.order_by(Assignment.completed_at.desc(), Assignment.assigned_at.desc()).all()
    categories = sorted({r.complaint.category for r in records if r.complaint})
    return render_template(
        "worker/history.html",
        records=records,
        q=q,
        category=category,
        categories=categories,
    )


# ==========================================================================
# 5. PERMITTED AVAILABILITY CONTROLS
# ==========================================================================
@worker_bp.route("/availability", methods=["POST"])
@worker_required
def update_availability():
    profile = current_user.worker_profile
    if profile is None:
        flash("No worker profile is linked to this account.", "warning")
        return redirect(url_for("worker.dashboard"))

    if profile.availability_status == "Inactive":
        flash("Your profile is marked Inactive by an administrator.", "danger")
        return redirect(url_for("worker.dashboard"))

    requested = (request.form.get("availability_status") or "").strip()
    if requested not in WORKER_PERMITTED_AVAILABILITY:
        flash("Invalid availability state selected.", "danger")
        return redirect(url_for("worker.dashboard"))

    # Enforce active assignment constraint: cannot go Off Duty while actively In Progress
    in_progress_count = (
        Assignment.query.join(Complaint, Assignment.complaint_id == Complaint.id)
        .filter(
            Assignment.worker_profile_id == profile.id,
            Assignment.is_active.is_(True),
            Complaint.status == ComplaintStatus.IN_PROGRESS,
        )
        .count()
    )
    if requested == "Off Duty" and in_progress_count > 0:
        flash(
            f"You have {in_progress_count} repair(s) currently In Progress. Submit or log a delay before going Off Duty.",
            "warning",
        )
        return redirect(url_for("worker.dashboard"))

    profile.availability_status = requested
    profile.is_available = requested == "Available"
    db.session.commit()

    log_audit_event(
        actor_id=current_user.id,
        action="worker.availability_updated",
        target_type="worker_profile",
        target_id=profile.id,
        details=f"Worker updated availability to {requested}.",
    )
    flash(f"Availability updated to {requested}.", "success")
    return redirect(url_for("worker.dashboard"))


@worker_bp.route("/availability/toggle", methods=["POST"])
@worker_required
def toggle_availability():
    """Quick toggle between Available and Busy (backwards-compatible)."""
    profile = current_user.worker_profile
    if profile is None:
        flash("No worker profile is linked to this account.", "warning")
        return redirect(url_for("worker.dashboard"))

    next_state = "Busy" if profile.availability_status == "Available" else "Available"
    profile.availability_status = next_state
    profile.is_available = next_state == "Available"
    db.session.commit()

    log_audit_event(
        actor_id=current_user.id,
        action="worker.toggle_availability",
        target_type="worker_profile",
        target_id=profile.id,
        details=f"Worker availability toggled to {next_state}.",
    )
    flash(f"Availability status updated to {next_state}.", "success")
    return redirect(url_for("worker.dashboard"))
