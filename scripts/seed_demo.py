"""Seed fictional, clearly labeled demonstration data for InfraGuard.

Run via:
    .venv\\Scripts\\python.exe scripts\\seed_demo.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import create_app  # noqa: E402
from app.extensions import db  # noqa: E402
from app.models import (  # noqa: E402
    ApplicationSetting,
    Assignment,
    Complaint,
    ComplaintCategory,
    ComplaintStatus,
    ComplaintStatusHistory,
    Notification,
    PriorityLevel,
    User,
    UserRole,
    WorkerProfile,
)


def seed_demo_data() -> None:
    """Populate idempotent fictional demonstration accounts, settings, and complaints.

    Refuses to run when FLASK_ENV=production so predictable demo credentials are
    never created in deployment environments.
    """
    import os

    if os.getenv("FLASK_ENV", "development").lower() == "production":
        raise RuntimeError(
            "Refusing to seed predictable demonstration accounts while FLASK_ENV=production. "
            "Use 'flask create-admin' to provision production accounts securely."
        )

    app = create_app("development")
    with app.app_context():
        # 1. Default application settings
        default_settings = [
            (
                "duplicate_radius_meters",
                "150",
                "int",
                "Geospatial radius in meters for duplicate complaint detection.",
            ),
            (
                "image_relevance_threshold",
                "0.72",
                "float",
                "Minimum confidence score for automatic road/drainage image acceptance.",
            ),
            (
                "image_manual_review_floor",
                "0.40",
                "float",
                "Confidence floor below which an image is rejected as irrelevant.",
            ),
            (
                "demo_banner_text",
                "Academic Civic-Tech Demonstration — Fictional Data Only",
                "string",
                "Banner displayed when DEMO_MODE is enabled.",
            ),
        ]
        for key, value, vtype, desc in default_settings:
            if not ApplicationSetting.query.filter_by(setting_key=key).first():
                db.session.add(
                    ApplicationSetting(
                        setting_key=key,
                        setting_value=value,
                        value_type=vtype,
                        description=desc,
                    )
                )

        # 2. Fictional demonstration users
        def _get_or_create_user(
            full_name: str, email: str, role: str, password: str, phone: str
        ) -> User:
            user = User.query.filter_by(email=email).first()
            if user is None:
                user = User(
                    full_name=full_name,
                    email=email,
                    role=role,
                    phone=phone,
                    is_active_account=True,
                    is_demo_account=True,
                )
                user.set_password(password)
                db.session.add(user)
                db.session.flush()
            return user

        admin = _get_or_create_user(
            "Amina Tariq (Demo Admin)",
            "admin@infraguard.demo",
            UserRole.ADMIN,
            "AdminDemo#2026",
            "+1-555-0100",
        )
        citizen = _get_or_create_user(
            "Bilal Hassan (Demo Citizen)",
            "citizen@infraguard.demo",
            UserRole.CITIZEN,
            "CitizenDemo#2026",
            "+1-555-0101",
        )
        worker_user_1 = _get_or_create_user(
            "Daud Khan (Demo Field Crew)",
            "worker1@infraguard.demo",
            UserRole.WORKER,
            "WorkerDemo#2026",
            "+1-555-0102",
        )
        worker_user_2 = _get_or_create_user(
            "Sana Malik (Demo Drainage Crew)",
            "worker2@infraguard.demo",
            UserRole.WORKER,
            "WorkerDemo#2026",
            "+1-555-0103",
        )

        # 3. Worker profiles
        wp1 = WorkerProfile.query.filter_by(user_id=worker_user_1.id).first()
        if wp1 is None:
            wp1 = WorkerProfile(
                user_id=worker_user_1.id,
                employee_code="IG-WRK-101",
                specialization="Asphalt & Road Resurfacing",
                service_zone="North Sector",
                is_available=True,
                max_active_tasks=5,
                completed_tasks_count=12,
            )
            db.session.add(wp1)

        wp2 = WorkerProfile.query.filter_by(user_id=worker_user_2.id).first()
        if wp2 is None:
            wp2 = WorkerProfile(
                user_id=worker_user_2.id,
                employee_code="IG-WRK-102",
                specialization="Stormwater Drainage & Manholes",
                service_zone="Central Sector",
                is_available=True,
                max_active_tasks=4,
                completed_tasks_count=9,
            )
            db.session.add(wp2)
        db.session.flush()

        # 4. Fictional demonstration complaints across lifecycle stages
        demo_complaints = [
            {
                "reference_code": "IG-2026-0001",
                "title": "Deep pothole near Civic Library crosswalk [Demo]",
                "description": (
                    "Fictional demo report: Wide asphalt pothole forming in the eastbound lane "
                    "creating hazards for cyclists and commuters."
                ),
                "category": ComplaintCategory.POTHOLE,
                "priority": PriorityLevel.HIGH,
                "status": ComplaintStatus.IN_PROGRESS,
                "latitude": 31.5204,
                "longitude": 74.3587,
                "address_text": "142 Oakridge Avenue, North Sector (Demo Location)",
                "ward_or_zone": "North Sector",
                "assign_to": wp1,
            },
            {
                "reference_code": "IG-2026-0002",
                "title": "Blocked stormwater grate causing curb pooling [Demo]",
                "description": (
                    "Fictional demo report: Accumulated silt and debris blocking the roadside "
                    "stormwater inlet after moderate rainfall."
                ),
                "category": ComplaintCategory.BLOCKED_DRAIN,
                "priority": PriorityLevel.CRITICAL,
                "status": ComplaintStatus.PENDING_REVIEW,
                "latitude": 31.5150,
                "longitude": 74.3440,
                "address_text": "88 Canal View Road, Central Sector (Demo Location)",
                "ward_or_zone": "Central Sector",
                "assign_to": None,
            },
            {
                "reference_code": "IG-2026-0003",
                "title": "Cracked manhole collar repaired near Market Square [Demo]",
                "description": (
                    "Fictional demo report: Concrete ring around roadside inspection chamber "
                    "re-cast and leveled with surrounding asphalt."
                ),
                "category": ComplaintCategory.BROKEN_MANHOLE,
                "priority": PriorityLevel.HIGH,
                "status": ComplaintStatus.RESOLVED,
                "latitude": 31.5292,
                "longitude": 74.3498,
                "address_text": "19 Market Square East, Central Sector (Demo Location)",
                "ward_or_zone": "Central Sector",
                "assign_to": wp2,
            },
            {
                "reference_code": "IG-2026-0004",
                "title": "Longitudinal road crack along Transit Corridor [Demo]",
                "description": (
                    "Fictional demo report: Surface fatigue cracking extending roughly 4 meters "
                    "near the bus bay approach."
                ),
                "category": ComplaintCategory.ROAD_CRACK,
                "priority": PriorityLevel.MEDIUM,
                "status": ComplaintStatus.ASSIGNED,
                "latitude": 31.5098,
                "longitude": 74.3532,
                "address_text": "405 Transit Parkway, South Sector (Demo Location)",
                "ward_or_zone": "South Sector",
                "assign_to": wp1,
            },
        ]

        for item in demo_complaints:
            if Complaint.query.filter_by(reference_code=item["reference_code"]).first():
                continue
            complaint = Complaint(
                reference_code=item["reference_code"],
                reporter_id=citizen.id,
                title=item["title"],
                description=item["description"],
                category=item["category"],
                priority=item["priority"],
                status=item["status"],
                latitude=item["latitude"],
                longitude=item["longitude"],
                address_text=item["address_text"],
                ward_or_zone=item["ward_or_zone"],
                is_demo_record=True,
            )
            db.session.add(complaint)
            db.session.flush()

            db.session.add(
                ComplaintStatusHistory(
                    complaint_id=complaint.id,
                    previous_status=None,
                    new_status=ComplaintStatus.PENDING_REVIEW,
                    changed_by_id=citizen.id,
                    remarks="Initial demonstration complaint submitted.",
                )
            )
            if item["status"] != ComplaintStatus.PENDING_REVIEW:
                db.session.add(
                    ComplaintStatusHistory(
                        complaint_id=complaint.id,
                        previous_status=ComplaintStatus.PENDING_REVIEW,
                        new_status=item["status"],
                        changed_by_id=admin.id,
                        remarks="Seeded demonstration lifecycle state.",
                    )
                )

            if item["assign_to"] is not None:
                db.session.add(
                    Assignment(
                        complaint_id=complaint.id,
                        worker_profile_id=item["assign_to"].id,
                        assigned_by_admin_id=admin.id,
                        instructions="Inspect site, secure perimeter, and document repair.",
                        is_active=(item["status"] != ComplaintStatus.RESOLVED),
                    )
                )

            db.session.add(
                Notification(
                    recipient_id=citizen.id,
                    complaint_id=complaint.id,
                    title=f"Report {complaint.reference_code} — {complaint.status}",
                    message=f"Demo record status is currently '{complaint.status}'.",
                    notification_type="status_update",
                )
            )

        db.session.commit()
        print("InfraGuard demonstration data seeded successfully.")


if __name__ == "__main__":
    seed_demo_data()
