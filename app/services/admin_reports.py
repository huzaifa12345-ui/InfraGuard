"""Formula-injection-safe CSV and ReportLab PDF export service for Admin Reports."""

from __future__ import annotations

import csv
from io import BytesIO, StringIO
from typing import Iterable

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FORMULA_TRIGGER_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection (CSV/DDE injection) on every exported cell."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in FORMULA_TRIGGER_PREFIXES:
        return "'" + text
    return text


def build_safe_csv(headers: list[str], rows: Iterable[list[object]]) -> bytes:
    """Serialize headers and rows into UTF-8 CSV bytes with formula injection protection."""
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow([sanitize_csv_cell(h) for h in headers])
    for row in rows:
        writer.writerow([sanitize_csv_cell(cell) for cell in row])
    return buf.getvalue().encode("utf-8-sig")


def build_summary_pdf(title: str, subtitle: str, headers: list[str], rows: list[list[object]]) -> BytesIO:
    """Generate an administrative summary PDF report using ReportLab."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=title,
    )
    styles = getSampleStyleSheet()
    story = [
        Paragraph(
            title,
            ParagraphStyle(
                "AdminReportTitle",
                parent=styles["Heading1"],
                textColor=colors.HexColor("#102C29"),
                fontSize=16,
                spaceAfter=4,
            ),
        ),
        Paragraph(
            subtitle,
            ParagraphStyle(
                "AdminReportSub",
                parent=styles["BodyText"],
                textColor=colors.HexColor("#64748B"),
                fontSize=9,
                spaceAfter=10,
            ),
        ),
        Spacer(1, 4),
    ]

    table_data = [headers] + [[str(c)[:60] for c in r] for r in rows[:150]]
    tbl = Table(table_data, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#102C29")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(tbl)
    doc.build(story)
    buffer.seek(0)
    return buffer
