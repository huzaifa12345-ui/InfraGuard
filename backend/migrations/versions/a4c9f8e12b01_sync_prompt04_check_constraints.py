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


def upgrade():
    with op.batch_alter_table("complaints", schema=None, recreate="always") as batch_op:
        batch_op.drop_constraint("valid_complaint_category", type_="check")
        batch_op.drop_constraint("valid_complaint_status", type_="check")
        batch_op.create_check_constraint(
            "valid_complaint_category",
            "category IN ('road_repair', 'drainage', 'other')",
        )
        batch_op.create_check_constraint(
            "valid_complaint_issue_type",
            "issue_type IN ('pothole', 'broken_road', 'road_crack', 'damaged_surface', 'blocked_drain', 'waterlogging', 'overflowing_drain', 'broken_manhole', 'other')",
        )
        batch_op.create_check_constraint(
            "valid_complaint_status",
            "status IN ('pending', 'approved', 'assigned', 'in_progress', 'work_submitted', 'returned_for_correction', 'resolved', 'rejected')",
        )

    with op.batch_alter_table("worker_assignments", schema=None, recreate="always") as batch_op:
        batch_op.drop_constraint("valid_assignment_status", type_="check")
        batch_op.create_check_constraint(
            "valid_assignment_status",
            "assignment_status IN ('assigned', 'accepted', 'in_progress', 'submitted', 'completed', 'reassigned', 'cancelled')",
        )


def downgrade():
    pass
