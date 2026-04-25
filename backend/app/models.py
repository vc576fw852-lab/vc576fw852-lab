from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Pair(Base):
    __tablename__ = "pairs"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    invite_token: Mapped[str] = mapped_column(String, unique=True, index=True)
    start_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    theme: Mapped[str] = mapped_column(String, default="rose", nullable=False)
    appearance: Mapped[str] = mapped_column(String, default="dark", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    members: Mapped[list["Member"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
        order_by="Member.slot",
    )
    events: Mapped[list["Event"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
    )
    countdowns: Mapped[list["Countdown"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
    )
    wishes: Mapped[list["Wish"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
    )
    capsules: Mapped[list["Capsule"]] = relationship(
        back_populates="pair",
        cascade="all, delete-orphan",
    )


class Member(Base):
    __tablename__ = "members"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(
        String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True
    )
    slot: Mapped[int] = mapped_column(Integer)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    photo_id: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="members")


class Event(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(
        String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    on_date: Mapped[date] = mapped_column(Date, nullable=False)
    recurrence: Mapped[str] = mapped_column(String, default="none", nullable=False)  # none|yearly|monthly
    color: Mapped[str] = mapped_column(String, default="rose", nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_slot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="events")


class Countdown(Base):
    __tablename__ = "countdowns"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(
        String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    started_on: Mapped[date] = mapped_column(Date, nullable=False)
    target_on: Mapped[date] = mapped_column(Date, nullable=False)
    color: Mapped[str] = mapped_column(String, default="rose", nullable=False)
    icon: Mapped[str] = mapped_column(String, default="hourglass", nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_slot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="countdowns")


class Wish(Base):
    __tablename__ = "wishes"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(
        String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    done: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_by_slot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="wishes")


class Capsule(Base):
    __tablename__ = "capsules"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    pair_id: Mapped[str] = mapped_column(
        String, ForeignKey("pairs.id", ondelete="CASCADE"), index=True
    )
    author_slot: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    unlock_on: Mapped[date] = mapped_column(Date, nullable=False)
    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pair: Mapped[Pair] = relationship(back_populates="capsules")
