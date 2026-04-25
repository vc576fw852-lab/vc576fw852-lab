from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def _default_data_dir() -> Path:
    # Honour explicit override first, then a Fly-style /data volume mount,
    # otherwise fall back to a local "data/" alongside the package.
    override = os.environ.get("LOVE_COUNTER_DATA_DIR")
    if override:
        return Path(override)
    fly_volume = Path("/data")
    if fly_volume.exists() and os.access(fly_volume, os.W_OK):
        return fly_volume
    return Path(__file__).resolve().parent.parent / "data"


DATA_DIR = _default_data_dir()
DATA_DIR.mkdir(parents=True, exist_ok=True)
PHOTOS_DIR = DATA_DIR / "photos"
PHOTOS_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "love_counter.db"
DB_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    DB_URL,
    connect_args={"check_same_thread": False},
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_column(table: str, column: str, ddl: str) -> None:
    """Add `column` to `table` if it doesn't already exist (lightweight SQLite migration)."""
    inspector = inspect(engine)
    if not inspector.has_table(table):
        return
    cols = {c["name"] for c in inspector.get_columns(table)}
    if column in cols:
        return
    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {ddl}"))


def run_lightweight_migrations() -> None:
    """Idempotent column additions for v2.

    Run before `Base.metadata.create_all` so the new columns appear with sane
    defaults on existing databases.
    """
    _ensure_column("pairs", "theme", "theme TEXT NOT NULL DEFAULT 'rose'")
    _ensure_column("pairs", "appearance", "appearance TEXT NOT NULL DEFAULT 'dark'")
