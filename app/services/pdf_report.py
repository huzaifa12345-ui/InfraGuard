"""ReportLab PDF summary generator for citizen & administrator complaint records.

Includes InfraGuard branding, complaint metadata, permitted status history
(excluding internal admin notes), embedded evidence thumbnails when present
on disk, and resolution details.
"""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from flask import current_app
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image as RLImage
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.complaint import Complaint
from app.models.workflow import RepairEvidence


def _safe_thumbnail(file_path: Path, max_w: float = 75 * mm, max_h: float = 52 * mm):
    if not file_path.is_file():
        return None
    try:
        img = RLImage(str(file_path))
        img._restrictSize(max_w, max_h)
        return img
    except Exception:
        return None


def generate_complaint_pdf(complaint: Complaint) -> BytesIO:
    """Build a citizen-safe PDF dossier for a complaint (never includes internal notes)."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"InfraGuard Report {complaint.reference_code}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "IGTitle",
        parent=styles["Heading1"],
        textColor=colors.HexColor("#102C29"),
        fontSize=17,
        spaceAfter=4,
    )
    heading_style = ParagraphStyle(
        "IGHeading",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#087F5B"),
        fontSize=11.5,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = styles["BodyText"]

    story = [
        Paragraph("InfraGuard — Civic Infrastructure Complaint Record", title_style),
        Paragraph(
            "Report. Repair. Rebuild. &bull; Official System Export (Academic Demonstration)",
            ParagraphStyle("Sub", parent=body_style, textColor=colors.HexColor("#64748B"), fontSize=8.5),
        ),
        Spacer(1, 8),
    ]

    meta_rows = [
        ["Reference Code", complaint.reference_code],
        ["Current Status", complaint.status],
        ["Category", complaint.category],
        ["Priority", complaint.priority],
        [
            "Submitted At",
            complaint.created_at.strftime("%Y-%m-%d %H:%M UTC") if complaint.created_at else "N/A",
        ],
        [
            "Resolved At",
            complaint.resolved_at.strftime("%Y-%m-%d %H:%M UTC") if complaint.resolved_at else "Not yet resolved",
        ],
        ["Location", f"{complaint.address_text} ({complaint.latitude:.5f}, {complaint.longitude:.5f})"],
    ]
    meta_table = Table(meta_rows, colWidths=[40 * mm, 130 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F8F5")),
                ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#102C29")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DCE4EE")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
            ]
        )
    )
    story.append(meta_table)

    story.append(Paragraph("Issue Description", heading_style))
    story.append(Paragraph(complaint.title, ParagraphStyle("Bold", parent=body_style, fontName="Helvetica-Bold")))
    story.append(Spacer(1, 3))
    story.append(Paragraph(complaint.description, body_style))

    # Embed permitted evidence thumbnails when files exist on disk
    thumbs = []
    if complaint.photographs:
        c_dir = Path(current_app.config["COMPLAINT_UPLOAD_DIR"])
        t = _safe_thumbnail(c_dir / complaint.photographs[0].stored_filename)
        if t is not None:
            thumbs.append(["Submitted Evidence", t])

    approved_ev = (
        RepairEvidence.query.filter_by(
            complaint_id=complaint.id, verification_status="approved"
        )
        .order_by(RepairEvidence.uploaded_at.desc())
        .first()
    )
    if approved_ev is not None:
        e_dir = Path(current_app.config["EVIDENCE_UPLOAD_DIR"])
        t_after = _safe_thumbnail(e_dir / approved_ev.stored_filename)
        if t_after is not None:
            thumbs.append(["Verified Repair Evidence", t_after])

    if thumbs:
        story.append(Paragraph("Photographic Evidence", heading_style))
        ev_tbl = Table(thumbs, colWidths=[45 * mm, 125 * mm])
        ev_tbl.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#DCE4EE")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(ev_tbl)

    story.append(Paragraph("Verified Progress Timeline", heading_style))
    if complaint.status_history:
        hist_rows = [["Timestamp (UTC)", "Status", "Role", "Remarks"]]
        for h in complaint.status_history:
            ts = h.created_at.strftime("%Y-%m-%d %H:%M") if h.created_at else ""
            role_lbl = (h.actor_role or (h.changed_by.role if h.changed_by else "system")).capitalize()
            hist_rows.append([ts, h.new_status, role_lbl, (h.remarks or "—")[:110]])
        hist_table = Table(hist_rows, colWidths=[34 * mm, 38 * mm, 24 * mm, 74 * mm])
        hist_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#102C29")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DCE4EE")),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(hist_table)
    else:
        story.append(Paragraph("Initial submission recorded.", body_style))

    if complaint.feedback:
        story.append(Paragraph("Citizen Resolution Feedback", heading_style))
        story.append(
            Paragraph(
                f"Rating: {complaint.feedback.rating} / 5"
                + (f" — {complaint.feedback.comment}" if complaint.feedback.comment else ""),
                body_style,
            )
        )

    doc.build(story)
    buffer.seek(0)
    return buffer
