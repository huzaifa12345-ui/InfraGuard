"""Sync Prompt 04 CHECK constraints for complaints and worker_assignments.

Revision ID: a4c9f8e12b01
Revises: db344274d035
Create Date: 2026-12-25 11:22:00.000000
"""

from alembic import op

revision = "a4c9f8e12b01"
down_revision = "db344274d035"
branch_labels = None
depends_on = None

CATEGORY_CHECK = "category IN ('road_repair', 'drainage', 'other')"
ISSUE_TYPE_CHECK = (
    "issue_type IN ('pothole', 'broken_road', 'road_crack', 'damaged_surface', "
    "'blocked_drain', 'waterlogging', 'overflowing_drain', 'broken_manhole', 'other')"
)
STATUS_CHECK = (
    "status IN ('pending', 'approved', 'assigned', 'in_progress', "
    "'work_submitted', 'returned_for_correction', 'resolved', 'rejected')"
)
ASSIGNMENT_STATUS_CHECK = (
    "assignment_status IN ('assigned', 'accepted', 'in_progress', "
    "'submitted', 'completed', 'reassigned', 'cancelled')"
)


def upgrade():
    dialect = op.get_bind().dialect.name

    if dialect == "sqlite":
        with op.batch_alter_table("complaints", schema=None, recreate="always") as batch_op:
            batch_op.drop_constraint("valid_complaint_category", type_="check")
            batch_op.drop_constraint("valid_complaint_status", type_="check")
            batch_op.create_check_constraint("valid_complaint_category", CATEGORY_CHECK)
            batch_op.create_check_constraint("valid_complaint_issue_type", ISSUE_TYPE_CHECK)
            batch_op.create_check_constraint("valid_complaint_status", STATUS_CHECK)

        with op.batch_alter_table("worker_assignments", schema=None, recreate="always") as batch_op:
            batch_op.drop_constraint("valid_assignment_status", type_="check")
            batch_op.create_check_constraint("valid_assignment_status", ASSIGNMENT_STATUS_CHECK)
    else:
        # PostgreSQL supports native ALTER TABLE DROP/ADD CONSTRAINT without recreating tables
        op.execute("ALTER TABLE complaints DROP CONSTRAINT IF EXISTS ck_complaints_valid_complaint_category")
        op.execute("ALTER TABLE complaints DROP CONSTRAINT IF EXISTS ck_complaints_valid_complaint_issue_type")
        op.execute("ALTER TABLE complaints DROP CONSTRAINT IF EXISTS ck_complaints_valid_complaint_status")
        op.create_check_constraint("ck_complaints_valid_complaint_category", "complaints", CATEGORY_CHECK)
        op.create_check_constraint("ck_complaints_valid_complaint_issue_type", "complaints", ISSUE_TYPE_CHECK)
        op.create_check_constraint("ck_complaints_valid_complaint_status", "complaints", STATUS_CHECK)

        op.execute("ALTER TABLE worker_assignments DROP CONSTRAINT IF EXISTS ck_worker_assignments_valid_assignment_status")
        op.create_check_constraint(
            "ck_worker_assignments_valid_assignment_status",
            "worker_assignments",
            ASSIGNMENT_STATUS_CHECK,
        )


def downgrade():
    pass
