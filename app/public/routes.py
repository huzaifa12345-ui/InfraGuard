"""Public routes: Living City homepage, map feed, tracker, support & legal content pages."""

from __future__ import annotations

from flask import abort, current_app, flash, jsonify, redirect, render_template, request, send_from_directory, url_for
from flask_login import current_user, login_required
from sqlalchemy import text

from app.extensions import db, limiter
from app.models.complaint import Complaint, ComplaintPhotograph
from app.models.constants import ComplaintCategory, ComplaintStatus, UserRole
from app.models.engagement import Notification
from app.models.system import SupportInquiry
from app.models.workflow import Assignment, RepairEvidence
from app.public import public_bp
from app.services.audit import log_audit_event
from app.services.stats import get_public_overview_stats
from app.utils.permissions import (
    can_access_complaint,
    can_access_photograph,
    can_access_repair_evidence,
)

ROAD_CATEGORIES = {
    ComplaintCategory.POTHOLE,
    ComplaintCategory.ROAD_CRACK,
    ComplaintCategory.ROAD_SUBSIDENCE,
    ComplaintCategory.DAMAGED_CURB,
}

DRAINAGE_CATEGORIES = {
    ComplaintCategory.BLOCKED_DRAIN,
    ComplaintCategory.BROKEN_MANHOLE,
    ComplaintCategory.WATERLOGGING,
}


def _category_group(category: str) -> str:
    if category in DRAINAGE_CATEGORIES:
        return "drainage"
    return "road"


@public_bp.route("/")
def index():
    """Render the premium Living City homepage with live database metrics."""
    stats = get_public_overview_stats()
    recent_complaints = (
        Complaint.query.order_by(Complaint.created_at.desc()).limit(6).all()
    )
    return render_template(
        "public/index.html",
        stats=stats,
        recent_complaints=recent_complaints,
    )


@public_bp.route("/report")
def report_entry():
    """Direct users cleanly to the photo-first reporting wizard or citizen sign-in."""
    if current_user.is_authenticated:
        if current_user.role == UserRole.CITIZEN:
            return redirect(url_for("citizen.report_start", new=1))
        return redirect(url_for(current_user.dashboard_endpoint()))
    return redirect(url_for("auth.login_citizen", next=url_for("citizen.report_start")))


@public_bp.route("/track", methods=["GET"])
def track_complaint():
    """Privacy-safe public complaint status tracker by reference code."""
    ref_code = (request.args.get("ref") or "").strip().upper()
    complaint = None
    searched = bool(ref_code)
    if ref_code:
        complaint = Complaint.query.filter_by(reference_code=ref_code).first()
    return render_template(
        "public/track.html",
        ref_code=ref_code,
        complaint=complaint,
        searched=searched,
    )


@public_bp.route("/about")
def about():
    stats = get_public_overview_stats()
    return render_template("public/about.html", stats=stats)


@public_bp.route("/help")
def help_center():
    return render_template("public/help.html")


@public_bp.route("/contact", methods=["GET", "POST"])
@limiter.limit("10 per hour", methods=["POST"])
def contact():
    if request.method == "POST":
        sender_name = (request.form.get("sender_name") or "").strip()[:120]
        sender_email = (request.form.get("sender_email") or "").strip().lower()[:180]
        topic = (request.form.get("topic") or "General Inquiry").strip()[:80]
        message = (request.form.get("message") or "").strip()[:1000]
        if len(message) < 10:
            flash("Please enter at least 10 characters describing your inquiry.", "warning")
            return render_template("public/contact.html"), 400

        try:
            inquiry = SupportInquiry(
                user_id=current_user.id if current_user.is_authenticated else None,
                sender_name=sender_name or (current_user.full_name if current_user.is_authenticated else None),
                sender_email=sender_email or (current_user.email if current_user.is_authenticated else None),
                topic=topic,
                message=message,
                status="open",
            )
            db.session.add(inquiry)
            db.session.flush()
            log_audit_event(
                actor_id=current_user.id if current_user.is_authenticated else None,
                action="public.support_inquiry",
                target_type="support_inquiry",
                target_id=inquiry.id,
                details=f"Stored support inquiry ({topic}).",
                commit=False,
            )
            db.session.commit()
        except Exception:
            db.session.rollback()
            flash("We could not save your support message due to a server error. Please try again.", "danger")
            return render_template("public/contact.html"), 500

        flash(
            "Your support message has been saved to the InfraGuard Support Inbox. Thank you for contacting us.",
            "success",
        )
        return redirect(url_for("public.contact"))

    return render_template("public/contact.html")


@public_bp.route("/notifications")
@login_required
def notifications_history():
    notifications = (
        Notification.query.filter_by(recipient_id=current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread_count = sum(1 for n in notifications if not n.is_read)
    return render_template(
        "auth/notifications.html",
        notifications=notifications,
        unread_count=unread_count,
    )


@public_bp.route("/notifications/mark-all-read", methods=["POST"])
@login_required
def mark_all_notifications_read():
    Notification.query.filter_by(recipient_id=current_user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    flash("All notifications marked as read.", "info")
    return redirect(url_for("public.notifications_history"))


@public_bp.route("/notifications/<int:notif_id>/open")
@login_required
def open_notification(notif_id: int):
    notif = db.session.get(Notification, notif_id)
    if notif is None or notif.recipient_id != current_user.id:
        abort(403)

    if not notif.is_read:
        notif.is_read = True
        db.session.commit()

    if notif.complaint_id:
        complaint = db.session.get(Complaint, notif.complaint_id)
        if complaint is not None and can_access_complaint(current_user, complaint):
            if current_user.role == UserRole.ADMIN:
                return redirect(url_for("admin.complaint_detail", complaint_id=complaint.id))
            if current_user.role == UserRole.CITIZEN:
                return redirect(url_for("citizen.complaint_detail", complaint_id=complaint.id))
            if current_user.role == UserRole.WORKER and current_user.worker_profile:
                assignment = (
                    Assignment.query.filter_by(
                        complaint_id=complaint.id,
                        worker_profile_id=current_user.worker_profile.id,
                    )
                    .order_by(Assignment.assigned_at.desc())
                    .first()
                )
                if assignment:
                    return redirect(url_for("worker.task_detail", assignment_id=assignment.id))

    return redirect(url_for("public.notifications_history"))


@public_bp.route("/api/notifications/unread")
@login_required
def api_unread_notifications():
    unread = Notification.query.filter_by(
        recipient_id=current_user.id, is_read=False
    ).count()
    return jsonify({"unread_count": unread})


@public_bp.route("/legal/privacy")
def privacy_policy():
    return render_template("public/legal_page.html", page_key="privacy")


@public_bp.route("/legal/terms")
def terms_and_conditions():
    return render_template("public/legal_page.html", page_key="terms")


@public_bp.route("/legal/accessibility")
def accessibility_statement():
    return render_template("public/legal_page.html", page_key="accessibility")


@public_bp.route("/guidelines/image-upload")
def image_upload_guidelines():
    return render_template("public/legal_page.html", page_key="image_guidelines")


@public_bp.route("/legal/responsible-use")
def responsible_use_policy():
    return render_template("public/legal_page.html", page_key="responsible_use")


@public_bp.route("/api/public/map-issues")
def public_map_issues():
    """Return privacy-safe geospatial complaint markers directly from SQLite.

    Coordinates are rounded to 3 decimal places (~110m neighborhood precision)
    and citizen identities, contact details, and private photos are never exposed.
    """
    group_filter = (request.args.get("group") or "all").strip().lower()
    status_filter = (request.args.get("status") or "all").strip()

    query = Complaint.query.order_by(Complaint.created_at.desc())
    if status_filter and status_filter != "all" and status_filter in ComplaintStatus.ALL:
        query = query.filter(Complaint.status == status_filter)

    complaints = query.limit(100).all()
    payload = []
    for c in complaints:
        group = _category_group(c.category)
        if group_filter in ("road", "drainage") and group != group_filter:
            continue
        payload.append(
            {
                "reference_code": c.reference_code,
                "title": c.title,
                "category": c.category,
                "service_group": group,
                "status": c.status,
                "priority": c.priority,
                "latitude": round(float(c.latitude), 3),
                "longitude": round(float(c.longitude), 3),
                "ward_or_zone": c.ward_or_zone or "General Zone",
                "is_demo_record": bool(c.is_demo_record),
                "reported_date": c.created_at.strftime("%Y-%m-%d") if c.created_at else "",
            }
        )

    return jsonify(
        {
            "count": len(payload),
            "filters": {"group": group_filter, "status": status_filter},
            "issues": payload,
        }
    )


@public_bp.route("/files/complaint-photo/<int:photo_id>")
@login_required
def serve_complaint_photo(photo_id: int):
    """Serve a private complaint photograph only to authorized users."""
    photo = db.session.get(ComplaintPhotograph, photo_id)
    if photo is None or not can_access_photograph(current_user, photo):
        abort(403)

    response = send_from_directory(
        current_app.config["COMPLAINT_UPLOAD_DIR"],
        photo.stored_filename,
        mimetype=photo.mime_type,
        as_attachment=False,
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@public_bp.route("/files/repair-evidence/<int:evidence_id>")
@login_required
def serve_repair_evidence(evidence_id: int):
    """Serve private repair evidence only to authorized users."""
    evidence = db.session.get(RepairEvidence, evidence_id)
    if evidence is None or not can_access_repair_evidence(current_user, evidence):
        abort(403)

    response = send_from_directory(
        current_app.config["EVIDENCE_UPLOAD_DIR"],
        evidence.stored_filename,
        mimetype=evidence.mime_type,
        as_attachment=False,
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@public_bp.route("/health")
def health():
    """Verify application and SQLite database connectivity + foreign-key pragma."""
    fk_status = db.session.execute(text("PRAGMA foreign_keys")).scalar()
    return jsonify(
        {
            "status": "ok",
            "service": "InfraGuard",
            "database": "connected",
            "sqlite_foreign_keys": bool(fk_status),
        }
    )
