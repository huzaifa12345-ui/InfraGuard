"""Worker blueprint package."""

from flask import Blueprint

worker_bp = Blueprint("worker", __name__)

from app.worker import routes  # noqa: E402, F401
