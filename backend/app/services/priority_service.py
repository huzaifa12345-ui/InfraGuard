"""Transparent rule-based priority suggestion engine (administrators may override)."""

from __future__ import annotations

from typing import Any

CRITICAL_KEYWORDS = ("collapse", "collapsed", "sinkhole", "accident", "flooding", "flooded", "open manhole", "missing manhole")
HIGH_KEYWORDS = ("school", "hospital", "clinic", "main road", "boulevard", "highway", "sewage", "deep", "blocking traffic", "waterlogging")


def suggest_complaint_priority(
    category: str,
    issue_type: str,
    text: str,
    nearby_related_count: int = 0,
) -> dict[str, Any]:
    """Compute a transparent, explainable priority suggestion (never a structural or legal assessment)."""
    score = 1
    reasons: list[str] = []
    lowered = (text or "").lower()

    if issue_type in {"broken_road", "broken_manhole", "overflowing_drain"}:
        score += 2
        reasons.append(f"Issue type '{issue_type.replace('_', ' ')}' typically warrants elevated review.")
    elif issue_type in {"pothole", "waterlogging", "blocked_drain"}:
        score += 1
        reasons.append(f"Issue type '{issue_type.replace('_', ' ')}' affects daily mobility or drainage.")

    matched_critical = [kw for kw in CRITICAL_KEYWORDS if kw in lowered]
    if matched_critical:
        score += 3
        reasons.append(f"Description mentions high-severity terms: {', '.join(matched_critical[:3])}.")

    matched_high = [kw for kw in HIGH_KEYWORDS if kw in lowered]
    if matched_high:
        score += 1
        reasons.append(f"Description references sensitive or high-traffic context: {', '.join(matched_high[:3])}.")

    if nearby_related_count >= 3:
        score += 2
        reasons.append(f"{nearby_related_count} nearby related complaints indicate a recurring area issue.")
    elif nearby_related_count >= 1:
        score += 1
        reasons.append(f"{nearby_related_count} nearby related complaint(s) recorded in this area.")

    if score >= 6:
        suggested = "critical"
    elif score >= 4:
        suggested = "high"
    elif score >= 2:
        suggested = "medium"
    else:
        suggested = "low"

    if not reasons:
        reasons.append("Standard baseline priority for routine review.")

    return {
        "suggested_priority": suggested,
        "rule_score": score,
        "reasons": reasons,
        "is_system_suggestion": True,
        "disclaimer": (
            "System suggestion only — does not constitute a structural, safety, or legal assessment. "
            "Administrators retain full authority to override priority."
        ),
    }
