"""Concurrency-safe human-readable complaint ID generator (e.g., IG-2026-00001).

How collision avoidance works across databases:
- PostgreSQL: Uses row-level pessimistic locking (`SELECT ... FOR UPDATE`) on the
  per-year row in `complaint_sequences`, ensuring strictly monotonic, race-free
  numbers under concurrent requests.
- SQLite: Uses an atomic `UPDATE ... SET last_number = last_number + 1` statement
  within the active transaction (with savepoint retry if two transactions race to
  insert the first row of a new year).
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from extensions import db
from app.models.complaint import ComplaintSequence


def generate_complaint_code(year: int | None = None, max_retries: int = 5) -> str:
    """Allocate the next unique complaint code for the given year."""
    target_year = year or datetime.now(timezone.utc).year
    dialect_name = db.session.get_bind().dialect.name

    for _ in range(max_retries):
        if dialect_name == "postgresql":
            seq = (
                db.session.execute(
                    select(ComplaintSequence)
                    .where(ComplaintSequence.year == target_year)
                    .with_for_update()
                )
                .scalar_one_or_none()
            )
            if seq is None:
                try:
                    with db.session.begin_nested():
                        db.session.add(ComplaintSequence(year=target_year, last_number=1))
                        db.session.flush()
                    return f"IG-{target_year}-00001"
                except IntegrityError:
                    continue

            seq.last_number += 1
            db.session.flush()
            return f"IG-{target_year}-{seq.last_number:05d}"

        # SQLite and other dialects: atomic UPDATE first, then insert-on-miss
        result = db.session.execute(
            update(ComplaintSequence)
            .where(ComplaintSequence.year == target_year)
            .values(last_number=ComplaintSequence.last_number + 1)
        )
        if result.rowcount == 0:
            try:
                with db.session.begin_nested():
                    db.session.add(ComplaintSequence(year=target_year, last_number=1))
                    db.session.flush()
                return f"IG-{target_year}-00001"
            except IntegrityError:
                continue

        current_value = db.session.execute(
            select(ComplaintSequence.last_number).where(ComplaintSequence.year == target_year)
        ).scalar_one()
        return f"IG-{target_year}-{current_value:05d}"

    raise RuntimeError(f"Failed to allocate complaint code for year {target_year} after {max_retries} retries.")
