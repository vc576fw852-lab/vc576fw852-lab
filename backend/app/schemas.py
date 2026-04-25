from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# ---- existing pair / member ----


class MemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slot: int
    name: str | None = None
    photo_url: str | None = None


class PairOut(BaseModel):
    id: str
    start_date: datetime | None = None
    created_at: datetime
    invite_token: str | None = None
    members: list[MemberOut]
    me_slot: int
    theme: str = "rose"
    appearance: str = "dark"


class CreatePairResponse(BaseModel):
    pair_id: str
    member_token: str
    invite_token: str


class JoinPairResponse(BaseModel):
    pair_id: str
    member_token: str


class UpdateStartDateIn(BaseModel):
    start_date: datetime | None = Field(default=None)


class UpdateMeIn(BaseModel):
    name: str | None = None


class UpdatePairAppearanceIn(BaseModel):
    theme: Literal["rose", "aurora", "sunset", "ocean", "forest"] | None = None
    appearance: Literal["dark", "light", "auto"] | None = None


# ---- events ----


Recurrence = Literal["none", "yearly", "monthly"]
EventColor = Literal["rose", "violet", "peach", "mint", "sky", "amber"]


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    on_date: date
    recurrence: Recurrence = "none"
    color: EventColor = "rose"
    note: str | None = Field(default=None, max_length=500)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    on_date: date
    recurrence: Recurrence
    color: EventColor
    note: str | None = None
    created_by_slot: int | None = None
    created_at: datetime


# ---- countdowns ----


CountdownColor = Literal["rose", "violet", "peach", "mint", "sky", "amber"]
CountdownIcon = Literal[
    "hourglass",
    "heart",
    "plane",
    "rocket",
    "cake",
    "star",
    "ring",
    "calendar",
    "graduation",
    "bell",
]


class CountdownIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    started_on: date
    target_on: date
    color: CountdownColor = "rose"
    icon: CountdownIcon = "hourglass"
    note: str | None = Field(default=None, max_length=500)


class CountdownOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    started_on: date
    target_on: date
    color: str
    icon: str
    note: str | None = None
    created_by_slot: int | None = None
    created_at: datetime


# ---- wishes ----


class WishIn(BaseModel):
    title: str = Field(min_length=1, max_length=180)


class WishUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    done: bool | None = None


class WishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    done: bool
    order_index: int
    created_by_slot: int | None = None
    completed_at: datetime | None = None
    created_at: datetime


# ---- capsules ----


class CapsuleIn(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    body: str = Field(min_length=1, max_length=2000)
    unlock_on: date


class CapsuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    author_slot: int
    title: str | None = None
    unlock_on: date
    is_unlocked: bool
    body: str | None = None  # only populated once unlock_on <= today
    opened_at: datetime | None = None
    created_at: datetime


# ---- aggregate dashboard ----


class DashboardOut(BaseModel):
    pair: PairOut
    events: list[EventOut]
    countdowns: list[CountdownOut]
    wishes: list[WishOut]
    capsules: list[CapsuleOut]
