"""Automatic screen-time measurement.

The browser extension (laptop) and the Android app measure time per category on the device and upload
only daily minutes per category: never websites, app names or content. A participant links a device by
typing a short pairing code from PeerPulse -> Settings; the device then gets its own upload-only token.
"""

import hashlib
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from .db import get_db
from .models import CheckIn, Device, Event, PairingCode, UsageDaily, User
from .security import consented_user

router = APIRouter()

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I lookalikes
CODE_TTL = timedelta(minutes=10)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite returns naive datetimes


# ------------------------------------------------------------------ pairing

@router.post("/devices/pairing-code")
def new_pairing_code(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    db.execute(delete(PairingCode).where(PairingCode.user_id == user.id))
    db.execute(delete(PairingCode).where(PairingCode.expires_at < _now()))
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
    db.add(PairingCode(code=code, user_id=user.id, expires_at=_now() + CODE_TTL))
    db.commit()
    return {"code": code, "expires_in": int(CODE_TTL.total_seconds())}


class PairIn(BaseModel):
    code: str = Field(min_length=6, max_length=12)
    kind: str = Field(pattern="^(browser|android)$")
    name: str = Field(min_length=1, max_length=80)


@router.post("/devices/pair")
def pair_device(body: PairIn, db: Session = Depends(get_db)):
    code = "".join(ch for ch in body.code.upper() if ch.isalnum())
    pc = db.get(PairingCode, code)
    if not pc or _aware(pc.expires_at) < _now():
        raise HTTPException(400, "That code is wrong or has expired. Make a new one in PeerPulse → Settings.")
    user = db.get(User, pc.user_id)
    token = secrets.token_urlsafe(32)
    dev = Device(user_id=user.id, kind=body.kind, name=body.name.strip()[:80], token_hash=_hash(token))
    db.add(dev)
    db.delete(pc)
    db.flush()
    db.add(Event(user_id=user.id, type="device_paired", payload={"device_id": dev.id, "kind": body.kind}))
    db.commit()
    return {"token": token, "device_id": dev.id, "name": user.display_name}


def current_device(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> Device:
    if not authorization or not authorization.startswith("Device "):
        raise HTTPException(401, "This device isn't linked to PeerPulse.")
    dev = db.scalar(select(Device).where(Device.token_hash == _hash(authorization[len("Device "):].strip())))
    if not dev:
        raise HTTPException(401, "This device was disconnected. Link it again from PeerPulse → Settings.")
    return dev


# ------------------------------------------------------------------ uploads from devices

class DayUsage(BaseModel):
    day: date
    total_min: float = Field(ge=0, le=1440)
    social_min: float = Field(ge=0, le=1440)
    video_min: float = Field(ge=0, le=1440)
    games_min: float = Field(ge=0, le=1440)
    study_min: float = Field(ge=0, le=1440)
    other_min: float = Field(ge=0, le=1440)


class UsageIn(BaseModel):
    days: list[DayUsage] = Field(min_length=1, max_length=14)


@router.post("/usage")
def upload_usage(body: UsageIn, dev: Device = Depends(current_device), db: Session = Depends(get_db)):
    """Upsert one row per device and day. Devices resend today and recent days, so the latest numbers win."""
    today, saved = date.today(), 0
    insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    for d in body.days:
        if not (today - timedelta(days=14) <= d.day <= today + timedelta(days=1)):  # +1: time zones ahead of the server
            continue
        parts = d.social_min + d.video_min + d.games_min + d.study_min + d.other_min
        values = {
            "total_min": min(1440.0, max(d.total_min, parts)),
            "social_min": d.social_min, "video_min": d.video_min, "games_min": d.games_min,
            "study_min": d.study_min, "other_min": d.other_min, "updated_at": _now(),
        }
        # Atomic upsert: a phone can send two uploads at once (app + background job) without a conflict.
        stmt = insert(UsageDaily).values(user_id=dev.user_id, device_id=dev.id, source=dev.kind, day=d.day, **values)
        db.execute(stmt.on_conflict_do_update(index_elements=["device_id", "day"], set_=values))
        saved += 1
    dev.last_seen_at = _now()
    db.commit()
    return {"ok": True, "saved": saved}


# ------------------------------------------------------------------ participant views

def device_out(d: Device) -> dict:
    return {"id": d.id, "kind": d.kind, "name": d.name, "created_at": d.created_at.isoformat(),
            "last_seen_at": _aware(d.last_seen_at).isoformat() if d.last_seen_at else None}


@router.get("/devices")
def list_devices(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Device).where(Device.user_id == user.id).order_by(Device.id)).all()
    return [device_out(d) for d in rows]


@router.delete("/devices/self")
def unlink_self(dev: Device = Depends(current_device), db: Session = Depends(get_db)):
    """'Disconnect' pressed in the extension / Android app itself."""
    db.execute(UsageDaily.__table__.update().where(UsageDaily.device_id == dev.id).values(device_id=None))
    db.add(Event(user_id=dev.user_id, type="device_unlinked", payload={"device_id": dev.id, "kind": dev.kind}))
    db.delete(dev)
    db.commit()
    return {"ok": True}


@router.get("/devices/self")
def device_self(dev: Device = Depends(current_device)):
    """Lets the extension / app check it's still linked."""
    return {"ok": True, "kind": dev.kind, "name": dev.name}


@router.delete("/devices/{device_id}")
def unlink_device(device_id: int, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    dev = db.get(Device, device_id)
    if not dev or dev.user_id != user.id:
        raise HTTPException(404, "Device not found")
    # Measured data already uploaded stays (it's study data the participant consented to); uploads stop.
    db.execute(UsageDaily.__table__.update().where(UsageDaily.device_id == dev.id).values(device_id=None))
    db.delete(dev)
    db.add(Event(user_id=user.id, type="device_unlinked", payload={"device_id": device_id, "kind": dev.kind}))
    db.commit()
    return {"ok": True}


def daily_series(db: Session, user_id: int, days: int = 14) -> list[dict]:
    """One entry per day that has data, in hours:
    - laptop and phone both measured (Android)        -> measured only
    - laptop measured + phone self-reported (iPhone)  -> measured + self-report added together
    - nothing measured                                -> the self-reported check-in hours
    plus mood/focus/note from the check-in."""
    since = date.today() - timedelta(days=days - 1)
    measured: dict[date, dict] = {}
    for r in db.scalars(select(UsageDaily).where(UsageDaily.user_id == user_id, UsageDaily.day >= since)):
        m = measured.setdefault(r.day, {"total": 0.0, "fun": 0.0, "study": 0.0, "sources": set()})
        m["total"] += r.total_min
        m["fun"] += r.social_min + r.video_min + r.games_min
        m["study"] += r.study_min
        m["sources"].add(r.source)
    checkins = {c.day: c for c in db.scalars(select(CheckIn).where(CheckIn.user_id == user_id, CheckIn.day >= since))}
    out = []
    for i in range(days):
        d = since + timedelta(days=i)
        m, c = measured.get(d), checkins.get(d)
        reported = c is not None and c.screen_hours is not None
        if m and reported and c.hours_scope == "phone" and "android" not in m["sources"]:
            screen = m["total"] / 60 + c.screen_hours
            social = m["fun"] / 60 + (c.social_hours or 0)
            study = m["study"] / 60 + (c.study_hours or 0)
            source = "measured+self-report"
        elif m:
            screen, social, study, source = m["total"] / 60, m["fun"] / 60, m["study"] / 60, "measured"
        elif reported:
            screen, social, study, source = c.screen_hours, c.social_hours, c.study_hours, "self-report"
        elif c:
            screen = social = study = source = None
        else:
            continue
        out.append({
            "day": d.isoformat(),
            "screen_h": round(screen, 2) if screen is not None else None,
            "social_h": round(social, 2) if social is not None else None,
            "study_h": round(study, 2) if study is not None else None,
            "source": source,
            "mood": c.mood if c else None,
            "focus": c.focus if c else None,
            "note": c.note if c else None,
            "checked_in": c is not None,
        })
    return out


def measured_today(db: Session, user_id: int) -> dict | None:
    rows = db.scalars(select(UsageDaily).where(UsageDaily.user_id == user_id, UsageDaily.day == date.today())).all()
    if not rows:
        return None
    h = lambda attr: round(sum(getattr(r, attr) for r in rows) / 60, 2)  # noqa: E731
    return {
        "screen_h": h("total_min"),
        "social_h": round(h("social_min") + h("video_min") + h("games_min"), 2),
        "social_only_h": h("social_min"),
        "video_h": h("video_min"),
        "games_h": h("games_min"),
        "study_h": h("study_min"),
        "other_h": h("other_min"),
        "sources": sorted({r.source for r in rows}),
        "updated_at": max(_aware(r.updated_at) for r in rows).isoformat(),
    }


@router.get("/usage/summary")
def usage_summary(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    devices = db.scalar(select(func.count()).select_from(Device).where(Device.user_id == user.id))
    return {"devices": devices, "today": measured_today(db, user.id), "days": daily_series(db, user.id, 14)}
