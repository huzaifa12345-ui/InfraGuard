"""Domain constants and controlled vocabularies for InfraGuard."""

from __future__ import annotations


class UserRole:
    CITIZEN = "citizen"
    ADMIN = "admin"
    WORKER = "worker"

    ALL = (CITIZEN, ADMIN, WORKER)


class ComplaintStatus:
    PENDING_REVIEW = "Pending Review"
    APPROVED = "Approved"
    ASSIGNED = "Assigned"
    ACCEPTED = "Accepted"
    IN_PROGRESS = "In Progress"
    AWAITING_VERIFICATION = "Awaiting Verification"
    RESOLVED = "Resolved"
    REJECTED = "Rejected"
    INFORMATION_REQUIRED = "Information Required"
    RETURNED_FOR_CORRECTION = "Returned for Correction"

    PRIMARY_FLOW = (
        PENDING_REVIEW,
        APPROVED,
        ASSIGNED,
        ACCEPTED,
        IN_PROGRESS,
        AWAITING_VERIFICATION,
        RESOLVED,
    )

    BRANCH_STATES = (
        REJECTED,
        INFORMATION_REQUIRED,
        RETURNED_FOR_CORRECTION,
    )

    ALL = PRIMARY_FLOW + BRANCH_STATES

    ACTIVE_STATES = (
        PENDING_REVIEW,
        APPROVED,
        ASSIGNED,
        ACCEPTED,
        IN_PROGRESS,
        AWAITING_VERIFICATION,
        INFORMATION_REQUIRED,
        RETURNED_FOR_CORRECTION,
    )


class ComplaintCategory:
    POTHOLE = "Pothole"
    ROAD_CRACK = "Road Surface Crack"
    ROAD_SUBSIDENCE = "Road Subsidence"
    BLOCKED_DRAIN = "Blocked Storm Drain"
    BROKEN_MANHOLE = "Damaged Manhole Cover"
    WATERLOGGING = "Drainage Waterlogging"
    DAMAGED_CURB = "Damaged Curb / Gutter"
    OTHER = "Other Road or Drainage Issue"

    ALL = (
        POTHOLE,
        ROAD_CRACK,
        ROAD_SUBSIDENCE,
        BLOCKED_DRAIN,
        BROKEN_MANHOLE,
        WATERLOGGING,
        DAMAGED_CURB,
        OTHER,
    )


class PriorityLevel:
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    CRITICAL = "Critical"

    ALL = (LOW, MEDIUM, HIGH, CRITICAL)


class VerificationDecision:
    RELEVANT = "relevant"
    UNCERTAIN = "uncertain"
    IRRELEVANT = "irrelevant"
    MANUAL_APPROVED = "manual_approved"
    MANUAL_REJECTED = "manual_rejected"

    ALL = (RELEVANT, UNCERTAIN, IRRELEVANT, MANUAL_APPROVED, MANUAL_REJECTED)
