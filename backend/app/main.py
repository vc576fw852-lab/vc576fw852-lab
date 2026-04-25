from __future__ import annotations

import io
import secrets
import uuid
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from .db import Base, PHOTOS_DIR, engine, get_db
from .models import Member, Pair
from .schemas import (
    CreatePairResponse,
    JoinPairResponse,
    MemberOut,
    PairOut,
    UpdateMeIn,
    UpdateStartDateIn,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Love Counter API", version="1.0.0")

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


def _get_member(db: Session, token: str | None) -> Member:
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing member token")
    member = db.get(Member, token)
    if member is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid member token")
    return member


def _serialize_pair(pair: Pair, me_slot: int) -> PairOut:
    # Invite token is only useful while one slot is empty.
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
    )


def _auth(
    x_member_token: str | None = Header(default=None, alias=TOKEN_HEADER),
    db: Session = Depends(get_db),
) -> tuple[Member, Session]:
    member = _get_member(db, x_member_token)
    return member, db


# ---------- routes ----------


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
        "inviter_photo_url": f"/api/photos/{inviter.photo_id}" if inviter and inviter.photo_id else None,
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

    # Center-crop to square then resize to keep the UI circles tidy.
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    img = img.resize((PHOTO_MAX_DIM, PHOTO_MAX_DIM), Image.LANCZOS)

    photo_id = _new_id()
    photo_path = PHOTOS_DIR / f"{photo_id}.jpg"
    img.save(photo_path, format="JPEG", quality=PHOTO_QUALITY, optimize=True)

    # Clean up prior photo file to keep disk tidy.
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
    # Guard against traversal: photo_id must be pure hex.
    if not photo_id.isalnum():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid photo id")
    path: Path = PHOTOS_DIR / f"{photo_id}.jpg"
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=3600"})
