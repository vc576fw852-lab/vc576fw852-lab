from __future__ import annotations

import io
import secrets
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import (
    Base,
    PHOTOS_DIR,
    engine,
    get_db,
    run_lightweight_migrations,
)
from .models import Capsule, Countdown, Event, Member, Pair, Wish
from .schemas import (
    CapsuleIn,
    CapsuleOut,
    CountdownIn,
    CountdownOut,
    CreatePairResponse,
    DashboardOut,
    EventIn,
    EventOut,
    JoinPairResponse,
    MemberOut,
    PairOut,
    UpdateMeIn,
    UpdatePairAppearanceIn,
    UpdateStartDateIn,
    WishIn,
    WishOut,
    WishUpdateIn,
)

run_lightweight_migrations()
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Love Counter API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- helpers ----------

TOKEN_HEADER = "X-Member-Token"
MAX_PHOTO_BYTES = 8 * 1024 * 1024  # 8 MB upload cap
PHOTO_MAX_DIM = 1024
PHOTO_QUALITY = 88


def _new_id() -> str:
    return uuid.uuid4().hex


def _new_token(nbytes: int = 18) -> str:
    return secrets.token_urlsafe(nbytes)


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _get_member(db: Session, token: str | None) -> Member:
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing member token")
    member = db.get(Member, token)
    if member is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid member token")
    return member


def _serialize_pair(pair: Pair, me_slot: int) -> PairOut:
    show_invite = len(pair.members) < 2
    return PairOut(
        id=pair.id,
        start_date=pair.start_date,
        created_at=pair.created_at,
        invite_token=pair.invite_token if show_invite else None,
        members=[
            MemberOut(
                slot=m.slot,
                name=m.name,
                photo_url=f"/api/photos/{m.photo_id}" if m.photo_id else None,
            )
            for m in sorted(pair.members, key=lambda x: x.slot)
        ],
        me_slot=me_slot,
        theme=pair.theme or "rose",
        appearance=pair.appearance or "dark",
    )


def _serialize_capsule(c: Capsule, today_: date | None = None) -> CapsuleOut:
    today_ = today_ or _today()
    unlocked = c.unlock_on <= today_
    return CapsuleOut(
        id=c.id,
        author_slot=c.author_slot,
        title=c.title,
        unlock_on=c.unlock_on,
        is_unlocked=unlocked,
        body=c.body if unlocked else None,
        opened_at=c.opened_at,
        created_at=c.created_at,
    )


def _auth(
    x_member_token: str | None = Header(default=None, alias=TOKEN_HEADER),
    db: Session = Depends(get_db),
) -> tuple[Member, Session]:
    member = _get_member(db, x_member_token)
    return member, db


# ---------- pair / member ----------


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/pair", response_model=CreatePairResponse, status_code=status.HTTP_201_CREATED)
def create_pair(db: Session = Depends(get_db)) -> CreatePairResponse:
    pair = Pair(id=_new_id(), invite_token=_new_token())
    member = Member(id=_new_token(24), pair_id=pair.id, slot=1)
    db.add_all([pair, member])
    db.commit()
    return CreatePairResponse(
        pair_id=pair.id,
        member_token=member.id,
        invite_token=pair.invite_token,
    )


@app.post("/api/pair/join/{invite_token}", response_model=JoinPairResponse)
def join_pair(invite_token: str, db: Session = Depends(get_db)) -> JoinPairResponse:
    pair = db.query(Pair).filter(Pair.invite_token == invite_token).one_or_none()
    if pair is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invite not found")
    if len(pair.members) >= 2:
        raise HTTPException(status.HTTP_409_CONFLICT, "This pair is already complete")
    member = Member(id=_new_token(24), pair_id=pair.id, slot=2)
    db.add(member)
    db.commit()
    return JoinPairResponse(pair_id=pair.id, member_token=member.id)


@app.get("/api/pair/invite/{invite_token}")
def inspect_invite(invite_token: str, db: Session = Depends(get_db)) -> dict:
    pair = db.query(Pair).filter(Pair.invite_token == invite_token).one_or_none()
    if pair is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invite not found")
    inviter = next((m for m in pair.members if m.slot == 1), None)
    return {
        "pair_id": pair.id,
        "full": len(pair.members) >= 2,
        "inviter_name": inviter.name if inviter else None,
        "inviter_photo_url": (
            f"/api/photos/{inviter.photo_id}" if inviter and inviter.photo_id else None
        ),
    }


@app.get("/api/pair/me", response_model=PairOut)
def get_my_pair(auth: tuple[Member, Session] = Depends(_auth)) -> PairOut:
    member, _db = auth
    return _serialize_pair(member.pair, member.slot)


@app.put("/api/pair/me/start-date", response_model=PairOut)
def update_start_date(
    payload: UpdateStartDateIn,
    auth: tuple[Member, Session] = Depends(_auth),
) -> PairOut:
    member, db = auth
    member.pair.start_date = payload.start_date
    db.commit()
    db.refresh(member.pair)
    return _serialize_pair(member.pair, member.slot)


@app.put("/api/pair/me/appearance", response_model=PairOut)
def update_pair_appearance(
    payload: UpdatePairAppearanceIn,
    auth: tuple[Member, Session] = Depends(_auth),
) -> PairOut:
    member, db = auth
    if payload.theme is not None:
        member.pair.theme = payload.theme
    if payload.appearance is not None:
        member.pair.appearance = payload.appearance
    db.commit()
    db.refresh(member.pair)
    return _serialize_pair(member.pair, member.slot)


@app.put("/api/pair/me", response_model=PairOut)
def update_me(
    payload: UpdateMeIn,
    auth: tuple[Member, Session] = Depends(_auth),
) -> PairOut:
    member, db = auth
    if payload.name is not None:
        member.name = payload.name.strip()[:80] or None
    db.commit()
    db.refresh(member.pair)
    return _serialize_pair(member.pair, member.slot)


@app.post("/api/pair/me/photo", response_model=PairOut)
async def upload_photo(
    file: UploadFile = File(...),
    auth: tuple[Member, Session] = Depends(_auth),
) -> PairOut:
    member, db = auth
    raw = await file.read()
    if not raw:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Empty file")
    if len(raw) > MAX_PHOTO_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "File too large")

    try:
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img)
        img = img.convert("RGB")
    except Exception as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unsupported image") from exc

    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    img = img.resize((PHOTO_MAX_DIM, PHOTO_MAX_DIM), Image.LANCZOS)

    photo_id = _new_id()
    photo_path = PHOTOS_DIR / f"{photo_id}.jpg"
    img.save(photo_path, format="JPEG", quality=PHOTO_QUALITY, optimize=True)

    if member.photo_id:
        old_path = PHOTOS_DIR / f"{member.photo_id}.jpg"
        try:
            old_path.unlink(missing_ok=True)
        except OSError:
            pass

    member.photo_id = photo_id
    db.commit()
    db.refresh(member.pair)
    return _serialize_pair(member.pair, member.slot)


@app.delete("/api/pair/me/photo", response_model=PairOut)
def delete_photo(auth: tuple[Member, Session] = Depends(_auth)) -> PairOut:
    member, db = auth
    if member.photo_id:
        old_path = PHOTOS_DIR / f"{member.photo_id}.jpg"
        try:
            old_path.unlink(missing_ok=True)
        except OSError:
            pass
        member.photo_id = None
        db.commit()
    db.refresh(member.pair)
    return _serialize_pair(member.pair, member.slot)


@app.get("/api/photos/{photo_id}")
def get_photo(photo_id: str) -> FileResponse:
    if not photo_id.isalnum():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid photo id")
    path: Path = PHOTOS_DIR / f"{photo_id}.jpg"
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return FileResponse(
        path,
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=3600"},
    )


# ---------- events ----------


@app.get("/api/pair/me/events", response_model=list[EventOut])
def list_events(auth: tuple[Member, Session] = Depends(_auth)) -> list[EventOut]:
    member, db = auth
    rows = (
        db.execute(
            select(Event)
            .where(Event.pair_id == member.pair_id)
            .order_by(Event.on_date.asc())
        )
        .scalars()
        .all()
    )
    return [EventOut.model_validate(r) for r in rows]


@app.post("/api/pair/me/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(payload: EventIn, auth: tuple[Member, Session] = Depends(_auth)) -> EventOut:
    member, db = auth
    ev = Event(
        id=_new_id(),
        pair_id=member.pair_id,
        title=payload.title.strip(),
        on_date=payload.on_date,
        recurrence=payload.recurrence,
        color=payload.color,
        note=(payload.note or None),
        created_by_slot=member.slot,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return EventOut.model_validate(ev)


@app.put("/api/pair/me/events/{event_id}", response_model=EventOut)
def update_event(
    event_id: str,
    payload: EventIn,
    auth: tuple[Member, Session] = Depends(_auth),
) -> EventOut:
    member, db = auth
    ev = db.get(Event, event_id)
    if ev is None or ev.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    ev.title = payload.title.strip()
    ev.on_date = payload.on_date
    ev.recurrence = payload.recurrence
    ev.color = payload.color
    ev.note = payload.note or None
    db.commit()
    db.refresh(ev)
    return EventOut.model_validate(ev)


@app.delete("/api/pair/me/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: str, auth: tuple[Member, Session] = Depends(_auth)) -> None:
    member, db = auth
    ev = db.get(Event, event_id)
    if ev is None or ev.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    db.delete(ev)
    db.commit()


# ---------- countdowns ----------


@app.get("/api/pair/me/countdowns", response_model=list[CountdownOut])
def list_countdowns(auth: tuple[Member, Session] = Depends(_auth)) -> list[CountdownOut]:
    member, db = auth
    rows = (
        db.execute(
            select(Countdown)
            .where(Countdown.pair_id == member.pair_id)
            .order_by(Countdown.target_on.asc())
        )
        .scalars()
        .all()
    )
    return [CountdownOut.model_validate(r) for r in rows]


@app.post(
    "/api/pair/me/countdowns",
    response_model=CountdownOut,
    status_code=status.HTTP_201_CREATED,
)
def create_countdown(
    payload: CountdownIn, auth: tuple[Member, Session] = Depends(_auth)
) -> CountdownOut:
    member, db = auth
    if payload.target_on < payload.started_on:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Target must be on/after start date")
    cd = Countdown(
        id=_new_id(),
        pair_id=member.pair_id,
        title=payload.title.strip(),
        started_on=payload.started_on,
        target_on=payload.target_on,
        color=payload.color,
        icon=payload.icon,
        note=payload.note or None,
        created_by_slot=member.slot,
    )
    db.add(cd)
    db.commit()
    db.refresh(cd)
    return CountdownOut.model_validate(cd)


@app.put("/api/pair/me/countdowns/{cd_id}", response_model=CountdownOut)
def update_countdown(
    cd_id: str, payload: CountdownIn, auth: tuple[Member, Session] = Depends(_auth)
) -> CountdownOut:
    member, db = auth
    cd = db.get(Countdown, cd_id)
    if cd is None or cd.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Countdown not found")
    if payload.target_on < payload.started_on:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Target must be on/after start date")
    cd.title = payload.title.strip()
    cd.started_on = payload.started_on
    cd.target_on = payload.target_on
    cd.color = payload.color
    cd.icon = payload.icon
    cd.note = payload.note or None
    db.commit()
    db.refresh(cd)
    return CountdownOut.model_validate(cd)


@app.delete("/api/pair/me/countdowns/{cd_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_countdown(cd_id: str, auth: tuple[Member, Session] = Depends(_auth)) -> None:
    member, db = auth
    cd = db.get(Countdown, cd_id)
    if cd is None or cd.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Countdown not found")
    db.delete(cd)
    db.commit()


# ---------- wishes ----------


@app.get("/api/pair/me/wishes", response_model=list[WishOut])
def list_wishes(auth: tuple[Member, Session] = Depends(_auth)) -> list[WishOut]:
    member, db = auth
    rows = (
        db.execute(
            select(Wish)
            .where(Wish.pair_id == member.pair_id)
            .order_by(Wish.done.asc(), Wish.order_index.asc(), Wish.created_at.asc())
        )
        .scalars()
        .all()
    )
    return [WishOut.model_validate(r) for r in rows]


@app.post("/api/pair/me/wishes", response_model=WishOut, status_code=status.HTTP_201_CREATED)
def create_wish(payload: WishIn, auth: tuple[Member, Session] = Depends(_auth)) -> WishOut:
    member, db = auth
    max_order = (
        db.execute(
            select(Wish.order_index)
            .where(Wish.pair_id == member.pair_id)
            .order_by(Wish.order_index.desc())
            .limit(1)
        )
        .scalar()
        or 0
    )
    w = Wish(
        id=_new_id(),
        pair_id=member.pair_id,
        title=payload.title.strip(),
        order_index=max_order + 1,
        created_by_slot=member.slot,
    )
    db.add(w)
    db.commit()
    db.refresh(w)
    return WishOut.model_validate(w)


@app.put("/api/pair/me/wishes/{wish_id}", response_model=WishOut)
def update_wish(
    wish_id: str, payload: WishUpdateIn, auth: tuple[Member, Session] = Depends(_auth)
) -> WishOut:
    member, db = auth
    w = db.get(Wish, wish_id)
    if w is None or w.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Wish not found")
    if payload.title is not None:
        w.title = payload.title.strip()
    if payload.done is not None and payload.done != w.done:
        w.done = payload.done
        w.completed_at = datetime.now(timezone.utc) if payload.done else None
    db.commit()
    db.refresh(w)
    return WishOut.model_validate(w)


@app.delete("/api/pair/me/wishes/{wish_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wish(wish_id: str, auth: tuple[Member, Session] = Depends(_auth)) -> None:
    member, db = auth
    w = db.get(Wish, wish_id)
    if w is None or w.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Wish not found")
    db.delete(w)
    db.commit()


# ---------- capsules (time-locked notes) ----------


@app.get("/api/pair/me/capsules", response_model=list[CapsuleOut])
def list_capsules(auth: tuple[Member, Session] = Depends(_auth)) -> list[CapsuleOut]:
    member, db = auth
    rows = (
        db.execute(
            select(Capsule)
            .where(Capsule.pair_id == member.pair_id)
            .order_by(Capsule.unlock_on.asc())
        )
        .scalars()
        .all()
    )
    return [_serialize_capsule(r) for r in rows]


@app.post(
    "/api/pair/me/capsules",
    response_model=CapsuleOut,
    status_code=status.HTTP_201_CREATED,
)
def create_capsule(
    payload: CapsuleIn, auth: tuple[Member, Session] = Depends(_auth)
) -> CapsuleOut:
    member, db = auth
    cap = Capsule(
        id=_new_id(),
        pair_id=member.pair_id,
        author_slot=member.slot,
        title=(payload.title or None),
        body=payload.body,
        unlock_on=payload.unlock_on,
    )
    db.add(cap)
    db.commit()
    db.refresh(cap)
    return _serialize_capsule(cap)


@app.post("/api/pair/me/capsules/{cap_id}/open", response_model=CapsuleOut)
def open_capsule(cap_id: str, auth: tuple[Member, Session] = Depends(_auth)) -> CapsuleOut:
    member, db = auth
    cap = db.get(Capsule, cap_id)
    if cap is None or cap.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Capsule not found")
    if cap.unlock_on > _today():
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Capsule is still locked")
    if cap.opened_at is None:
        cap.opened_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(cap)
    return _serialize_capsule(cap)


@app.delete("/api/pair/me/capsules/{cap_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_capsule(cap_id: str, auth: tuple[Member, Session] = Depends(_auth)) -> None:
    member, db = auth
    cap = db.get(Capsule, cap_id)
    if cap is None or cap.pair_id != member.pair_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Capsule not found")
    db.delete(cap)
    db.commit()


# ---------- aggregate dashboard fetch ----------


@app.get("/api/pair/me/dashboard", response_model=DashboardOut)
def dashboard(auth: tuple[Member, Session] = Depends(_auth)) -> DashboardOut:
    member, db = auth
    pair = member.pair
    today_ = _today()
    return DashboardOut(
        pair=_serialize_pair(pair, member.slot),
        events=[
            EventOut.model_validate(e)
            for e in sorted(pair.events, key=lambda x: x.on_date)
        ],
        countdowns=[
            CountdownOut.model_validate(c)
            for c in sorted(pair.countdowns, key=lambda x: x.target_on)
        ],
        wishes=[
            WishOut.model_validate(w)
            for w in sorted(
                pair.wishes,
                key=lambda x: (x.done, x.order_index, x.created_at),
            )
        ],
        capsules=[
            _serialize_capsule(c, today_)
            for c in sorted(pair.capsules, key=lambda x: x.unlock_on)
        ],
    )
