"""Package InfraGuard into a clean, submission-ready dist/InfraGuard-Complete.zip archive."""

from __future__ import annotations

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_ZIP = ROOT / "dist" / "InfraGuard-Complete.zip"

EXCLUDE_DIRS = {
    ".venv",
    "venv",
    "__pycache__",
    ".pytest_cache",
    ".git",
    "dist",
    "htmlcov",
    "test-results",
    "playwright-report",
}

EXCLUDE_FILES = {
    ".env",
    ".coverage",
    "Thumbs.db",
    ".DS_Store",
}


def should_include(rel_path: Path) -> bool:
    parts = set(rel_path.parts)
    if parts & EXCLUDE_DIRS:
        return False
    if rel_path.name in EXCLUDE_FILES:
        return False
    if rel_path.suffix in {".pyc", ".pyo", ".db", ".db-wal", ".db-shm", ".db-journal"}:
        return False
    # Exclude private runtime uploads (keep directory structure via .gitkeep if present)
    if len(rel_path.parts) >= 2 and rel_path.parts[0] == "instance" and rel_path.parts[1] == "uploads":
        return rel_path.name == ".gitkeep"
    return True


def build_zip() -> Path:
    DIST_ZIP.parent.mkdir(parents=True, exist_ok=True)
    file_count = 0
    with zipfile.ZipFile(DIST_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for path in sorted(ROOT.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(ROOT)
            if not should_include(rel):
                continue
            zf.write(path, arcname=f"InfraGuard/{rel.as_posix()}")
            file_count += 1

    size_kb = round(DIST_ZIP.stat().st_size / 1024, 1)
    print(f"Created {DIST_ZIP} ({file_count} files, {size_kb} KB)")
    return DIST_ZIP


if __name__ == "__main__":
    build_zip()
