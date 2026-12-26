"""Production WSGI entrypoint for Gunicorn when root directory is backend/."""

import os

from app import create_app

application = create_app(os.getenv("FLASK_ENV", "production"))
app = application
