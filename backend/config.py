"""Centralized Flask configuration for Development, Testing, and Production."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
INSTANCE_DIR = BASE_DIR / "instance"

# Load backend/.env if present without overriding already exported system env vars.
load_dotenv(BASE_DIR / ".env")


def _normalize_database_url(raw_url: str | None) -> str:
    """Resolve database URL for SQLite (local) or PostgreSQL (production)."""
    if not raw_url:
        INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{(INSTANCE_DIR / 'infraguard.db').as_posix()}"

    # Handle legacy postgres:// scheme emitted by some hosting platforms
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+psycopg://", 1)

    if raw_url.startswith("postgresql://") and "+psycopg" not in raw_url:
        return raw_url.replace("postgresql://", "postgresql+psycopg://", 1)

    # Resolve relative sqlite:///infraguard.db paths inside backend/instance/
    if raw_url.startswith("sqlite:///") and not raw_url.startswith("sqlite:///:memory:"):
        db_path = raw_url.removeprefix("sqlite:///")
        if not Path(db_path).is_absolute():
            INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
            resolved = (INSTANCE_DIR / db_path).resolve()
            return f"sqlite:///{resolved.as_posix()}"

    return raw_url


def _parse_cors_origins(raw_origins: str | None) -> list[str]:
    if not raw_origins:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


class BaseConfig:
    """Shared base configuration."""

    APP_NAME = "InfraGuard API"
    API_VERSION = "v1"
    APP_VERSION = "0.1.0"

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-insecure-key-replace-in-env")
    AUTH_TOKEN_MAX_AGE_SECONDS = int(os.getenv("AUTH_TOKEN_MAX_AGE_SECONDS", "86400"))
    PASSWORD_RESET_MAX_AGE_SECONDS = int(os.getenv("PASSWORD_RESET_MAX_AGE_SECONDS", "1800"))
    ALLOW_DEV_RESET_TOKEN_RESPONSE = os.getenv("ALLOW_DEV_RESET_TOKEN_RESPONSE", "false").lower() in {
        "1",
        "true",
        "yes",
    }

    SQLALCHEMY_DATABASE_URI = _normalize_database_url(os.getenv("DATABASE_URL"))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
    }

    CORS_ORIGINS = _parse_cors_origins(os.getenv("CORS_ORIGINS"))

    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "200 per day;50 per hour")
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True

    STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local").lower()
    LOCAL_UPLOAD_FOLDER = str((BASE_DIR / os.getenv("LOCAL_UPLOAD_FOLDER", "instance/uploads")).resolve())
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH_MB", "10")) * 1024 * 1024

    S3_BUCKET_NAME = os.getenv("S3_BUCKET_NAME", "")
    S3_REGION = os.getenv("S3_REGION", "")
    S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL", "")
    S3_ACCESS_KEY_ID = os.getenv("S3_ACCESS_KEY_ID", "")
    S3_SECRET_ACCESS_KEY = os.getenv("S3_SECRET_ACCESS_KEY", "")

    # Intelligent Features & Duplicate Detection Thresholds
    DUPLICATE_DISTANCE_METERS = float(os.getenv("DUPLICATE_DISTANCE_METERS", "100.0"))
    DUPLICATE_SIMILARITY_THRESHOLD = float(os.getenv("DUPLICATE_SIMILARITY_THRESHOLD", "0.70"))
    DUPLICATE_WINDOW_DAYS = int(os.getenv("DUPLICATE_WINDOW_DAYS", "30"))
    ML_CONFIDENCE_THRESHOLD = float(os.getenv("ML_CONFIDENCE_THRESHOLD", "0.60"))

    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
    JSON_SORT_KEYS = False


class DevelopmentConfig(BaseConfig):
    """Local development configuration (SQLite by default)."""

    ENV_NAME = "development"
    DEBUG = True


class TestingConfig(BaseConfig):
    """Automated testing configuration using in-memory SQLite."""

    ENV_NAME = "testing"
    TESTING = True
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    RATELIMIT_ENABLED = False
    ALLOW_DEV_RESET_TOKEN_RESPONSE = True
    SECRET_KEY = "test-secret-key-not-for-production"


class ProductionConfig(BaseConfig):
    """Production configuration (PostgreSQL recommended via DATABASE_URL)."""

    ENV_NAME = "production"
    DEBUG = False

    @classmethod
    def validate(cls) -> None:
        secret = os.getenv("SECRET_KEY", "")
        if not secret or len(secret) < 24 or secret.startswith("change-me") or secret.startswith("dev-only"):
            raise RuntimeError("SECRET_KEY must be set to a strong secret (min 24 chars) in production.")
        db_url = os.getenv("DATABASE_URL", "")
        if not db_url:
            raise RuntimeError("DATABASE_URL must be configured in production.")
        if db_url.startswith("sqlite"):
            raise RuntimeError("SQLite is not permitted in production; configure PostgreSQL via DATABASE_URL.")
        if "*" in cls.CORS_ORIGINS:
            raise RuntimeError("Wildcard CORS_ORIGINS '*' is not permitted in production.")


CONFIG_MAP: dict[str, type[BaseConfig]] = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(env_name: str | None = None) -> type[BaseConfig]:
    resolved = (env_name or os.getenv("FLASK_ENV") or "development").lower()
    config_cls = CONFIG_MAP.get(resolved, DevelopmentConfig)
    if config_cls is ProductionConfig:
        ProductionConfig.validate()
    return config_cls
