from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slot: int
    name: str | None = None
    photo_url: str | None = None


class PairOut(BaseModel):
    id: str
    start_date: datetime | None = None
    created_at: datetime
    invite_token: str | None = None  # only exposed while the pair still has an empty slot
    members: list[MemberOut]
    me_slot: int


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
