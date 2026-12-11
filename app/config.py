"""Configuration classes for InfraGuard."""

from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
INSTANCE_DIR = BASE_DIR / "instance"
DB_DIR = INSTANCE_DIR / "database"
UPLOAD_DIR = INSTANCE_DIR / "uploads"


def _sqlite_uri(filename: str) -> str:
    db_path = (DB_DIR / filename).resolve()
    return f"sqlite:///{db_path.as_posix()}"


class BaseConfig:
    """Shared base configuration across all environments."""

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-in-env-before-deployment-9f2c4a")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL") or _sqlite_uri("infraguard.db")

    # Security & Session Hardening
    HTTPS_ENABLED = os.getenv("HTTPS_ENABLED", "false").lower() == "true"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = HTTPS_ENABLED
    REMEMBER_COOKIE_HTTPONLY = True
    REMEMBER_COOKIE_SAMESITE = "Lax"
    REMEMBER_COOKIE_SECURE = HTTPS_ENABLED
    REMEMBER_COOKIE_DURATION = timedelta(days=7)
    PERMANENT_SESSION_LIFETIME = timedelta(
        minutes=int(os.getenv("SESSION_INACTIVITY_MINUTES", "45"))
    )
    SESSION_INACTIVITY_MINUTES = int(os.getenv("SESSION_INACTIVITY_MINUTES", "45"))
    PASSWORD_RESET_TOKEN_MINUTES = int(os.getenv("PASSWORD_RESET_TOKEN_MINUTES", "30"))
    WTF_CSRF_ENABLED = True
    WTF_CSRF_TIME_LIMIT = 3600

    # Optional SMTP Email Delivery (for password reset)
    MAIL_SERVER = os.getenv("MAIL_SERVER", "").strip()
    MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))
    MAIL_USE_TLS = os.getenv("MAIL_USE_TLS", "true").lower() == "true"
    MAIL_USERNAME = os.getenv("MAIL_USERNAME", "").strip()
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "").strip()
    MAIL_FROM = os.getenv("MAIL_FROM", "").strip()

    # Private Upload Storage (never exposed directly under /static)
    UPLOAD_ROOT = str(UPLOAD_DIR)
    COMPLAINT_UPLOAD_DIR = str(UPLOAD_DIR / "complaints")
    EVIDENCE_UPLOAD_DIR = str(UPLOAD_DIR / "evidence")
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH_MB", "10")) * 1024 * 1024
    IMAGE_MAX_DECODED_PIXELS = int(os.getenv("IMAGE_MAX_DECODED_PIXELS", "25000000"))
    ALLOWED_IMAGE_EXTENSIONS = frozenset({"jpg", "jpeg", "png", "webp"})
    ALLOWED_IMAGE_MIMES = frozenset({"image/jpeg", "image/png", "image/webp"})

    # Machine Learning & Duplicate / Related Issue Thresholds
    IMAGE_MODEL_PATH = os.getenv(
        "IMAGE_MODEL_PATH",
        str(BASE_DIR / "ml" / "trained_models" / "image_relevance_mobilenetv3.pt"),
    )
    IMAGE_RELEVANT_THRESHOLD = float(os.getenv("IMAGE_RELEVANT_THRESHOLD", "0.72"))
    IMAGE_IRRELEVANT_THRESHOLD = float(os.getenv("IMAGE_IRRELEVANT_THRESHOLD", "0.70"))
    TEXT_MODEL_PATH = os.getenv(
        "TEXT_MODEL_PATH",
        str(BASE_DIR / "ml" / "trained_models" / "text_classifier.joblib"),
    )
    TEXT_CLASSIFIER_MIN_CONFIDENCE = float(
        os.getenv("TEXT_CLASSIFIER_MIN_CONFIDENCE", "0.52")
    )
    DUPLICATE_MAX_DISTANCE_METERS = float(
        os.getenv("DUPLICATE_MAX_DISTANCE_METERS", "100")
    )
    DUPLICATE_MIN_TEXT_SIMILARITY = float(
        os.getenv("DUPLICATE_MIN_TEXT_SIMILARITY", "0.70")
    )
    DUPLICATE_TIME_WINDOW_DAYS = int(os.getenv("DUPLICATE_TIME_WINDOW_DAYS", "30"))
    RELATED_ISSUE_RADIUS_METERS = float(
        os.getenv("RELATED_ISSUE_RADIUS_METERS", "120")
    )

    # Rate Limiting
    RATELIMIT_ENABLED = True
    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "200 per day;50 per hour")
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True

    # Application Identity & Transparent Configuration
    APP_NAME = "InfraGuard"
    APP_TAGLINE = "Report. Repair. Rebuild."
    APP_VERSION = "1.0.0-alpha"
    DISPLAY_TIMEZONE = os.getenv("DISPLAY_TIMEZONE", "UTC").strip() or "UTC"
    DEMO_MODE = os.getenv("DEMO_MODE", "true").lower() == "true"
    SERVICE_AREA = os.getenv(
        "SERVICE_AREA",
        "University Civic-Tech Demonstration Zone (Fictional Testbed)",
    )
    SUPPORT_EMAIL = os.getenv("SUPPORT_EMAIL", "").strip()
    SOCIAL_GITHUB_URL = os.getenv("SOCIAL_GITHUB_URL", "").strip()
    SOCIAL_LINKEDIN_URL = os.getenv("SOCIAL_LINKEDIN_URL", "").strip()


class DevelopmentConfig(BaseConfig):
    """Local development settings."""

    DEBUG = True
    TEMPLATES_AUTO_RELOAD = True


class TestingConfig(BaseConfig):
    """Isolated automated testing settings."""

    TESTING = True
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    WTF_CSRF_ENABLED = False
    RATELIMIT_ENABLED = False
    SECRET_KEY = "test-secret-key-not-for-production"


class ProductionConfig(BaseConfig):
    """Hardened production settings (debug strictly disabled)."""

    DEBUG = False
    TESTING = False
    SESSION_COOKIE_SECURE = os.getenv("HTTPS_ENABLED", "true").lower() == "true"
    REMEMBER_COOKIE_SECURE = SESSION_COOKIE_SECURE


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}
