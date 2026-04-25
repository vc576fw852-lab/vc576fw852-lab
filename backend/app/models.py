from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Pair(Base):
    __tablename__ = "pairs"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    invite_token: Mapped[str] = mapped_column(String, unique=True, index=True)
    start_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    members: Mapped[list["Member"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
        order_by="Member.slot",
    )


class Member(Base):
    __tablename__ = "members"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True)
    slot: Mapped[int] = mapped_column(Integer)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    photo_id: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="members")
