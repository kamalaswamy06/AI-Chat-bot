import asyncio
import csv
import io
import json
import logging
import os
import random
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, inspect, select, text
from sqlalchemy.orm import Session

from . import mentor, push, usage
from .db import Base, SessionLocal, engine, get_db
from .models import (
    ChatMessage, CheckIn, Device, Event, Notification, NotificationPref, Nudge, PairingCode, PushToken,
    SurveyResponse, UsageDaily, User,
)
from .security import (
    ADMIN_EMAILS, admin_user, consented_user, current_user, hash_password, make_token, verify_password,
)

Base.metadata.create_all(engine)

# Migration: columns added after the tables were first created (create_all doesn't alter existing tables).
if "hours_scope" not in {c["name"] for c in inspect(engine).get_columns("checkins")}:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE checkins ADD COLUMN hours_scope VARCHAR(10)"))

if engine.dialect.name == "postgresql":
    # Supabase exposes the public schema through its auto-generated web API. Row Level Security with
    # no policies blocks that API (anon / publishable key) completely; this backend connects as the
    # table owner, which RLS doesn't restrict.
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            conn.execute(text(f'ALTER TABLE "{table.name}" ENABLE ROW LEVEL SECURITY'))
        # Migration: self-reported hours became optional when automatic measurement was added.
        for col in ("screen_hours", "social_hours", "study_hours"):
            conn.execute(text(f"ALTER TABLE checkins ALTER COLUMN {col} DROP NOT NULL"))

log = logging.getLogger("peerpulse")


async def reminder_loop():
    while True:
        try:
            n = await asyncio.to_thread(push.send_due_reminders)
            if n:
                log.info("sent %d check-in reminders", n)
        except Exception:
            log.exception("reminder job failed")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Runs inside the API process. Run ONE backend instance, or reminders would be sent once per instance.
    task = asyncio.create_task(reminder_loop())
    yield
    task.cancel()


app = FastAPI(title="PeerPulse research API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FRONTEND_ORIGINS", "http://localhost:3000").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(usage.router)

CONSENT_VERSION = "1.0"


def log_event(db: Session, user: User, type_: str, **payload) -> None:
    db.add(Event(user_id=user.id, type=type_, payload=payload))


def assign_group(db: Session) -> str:
    """Balanced randomisation: join the smaller arm; break ties at random."""
    counts = dict(db.execute(
        select(User.group, func.count()).where(User.role == "participant").group_by(User.group)
    ).all())
    i, c = counts.get("intervention", 0), counts.get("control", 0)
    if i == c:
        return random.choice(["intervention", "control"])
    return "intervention" if i < c else "control"


def user_out(u: User, db: Session) -> dict:
    has_baseline = db.scalar(select(func.count()).select_from(SurveyResponse).where(
        SurveyResponse.user_id == u.id, SurveyResponse.phase == "baseline")) > 0
    return {
        "email": u.email,
        "name": u.display_name,
        "participant_code": u.participant_code,
        "role": u.role,
        "consented": u.consented_at is not None,
        "baseline_done": has_baseline,
        # Participants are blind to their arm; only researchers see it.
        "group": u.group if u.role == "admin" else None,
    }


# ------------------------------------------------------------------ auth

class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str | None = Field(default=None, max_length=80)


@app.post("/auth/register")
def register(body: Credentials, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    is_admin = email in ADMIN_EMAILS
    user = User(
        email=email,
        password_hash=hash_password(body.password),
        participant_code="P-" + secrets.token_hex(3).upper(),
        group="none" if is_admin else assign_group(db),
        role="admin" if is_admin else "participant",
        display_name=(body.name or "").strip() or None,
    )
    db.add(user)
    db.flush()
    log_event(db, user, "register")
    db.commit()
    return {"token": make_token(user.id), "user": user_out(user, db)}


@app.post("/auth/login")
def login(body: Credentials, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    log_event(db, user, "login")
    db.commit()
    return {"token": make_token(user.id), "user": user_out(user, db)}


@app.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return user_out(user, db)


@app.post("/consent")
def consent(user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.consented_at = datetime.now(timezone.utc)
    log_event(db, user, "consent", version=CONSENT_VERSION)
    db.commit()
    return user_out(user, db)


@app.delete("/me")
def withdraw(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Right to withdraw: permanently delete the participant and all their data."""
    for model in (Event, Notification, PushToken, NotificationPref, Nudge, ChatMessage, CheckIn, SurveyResponse,
                  UsageDaily, PairingCode, Device):
        db.execute(delete(model).where(model.user_id == user.id))
    db.delete(user)
    db.commit()
    return {"deleted": True}


# ------------------------------------------------------------------ surveys

class SurveyIn(BaseModel):
    instrument: str = Field(pattern="^sas_sv$")
    phase: str = Field(pattern="^(baseline|post)$")
    answers: list[int] = Field(min_length=10, max_length=10)


@app.post("/surveys")
def submit_survey(body: SurveyIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    if any(a < 1 or a > 6 for a in body.answers):
        raise HTTPException(422, "Answers must be between 1 and 6")
    score = float(sum(body.answers))
    db.add(SurveyResponse(user_id=user.id, instrument=body.instrument, phase=body.phase,
                          answers=body.answers, score=score))
    log_event(db, user, "survey", instrument=body.instrument, phase=body.phase, score=score)
    db.commit()
    return {"score": score}


# ------------------------------------------------------------------ check-ins

class CheckInIn(BaseModel):
    # Hours are left empty when the student's devices measure them automatically.
    screen_hours: float | None = Field(default=None, ge=0, le=24)
    social_hours: float | None = Field(default=None, ge=0, le=24)
    study_hours: float | None = Field(default=None, ge=0, le=24)
    hours_scope: str = Field(default="all", pattern="^(all|phone)$")
    mood: int = Field(ge=1, le=5)
    focus: int = Field(ge=1, le=5)
    note: str | None = Field(default=None, max_length=500)


def checkin_out(c: CheckIn) -> dict:
    return {"day": c.day.isoformat(), "screen_hours": c.screen_hours, "social_hours": c.social_hours,
            "study_hours": c.study_hours, "hours_scope": c.hours_scope or "all",
            "mood": c.mood, "focus": c.focus, "note": c.note}


@app.post("/checkins")
def upsert_checkin(body: CheckInIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    if body.screen_hours is not None and body.social_hours is not None and body.social_hours > body.screen_hours:
        raise HTTPException(422, "Social media time can’t be more than total screen time")
    today = date.today()
    ci = db.scalar(select(CheckIn).where(CheckIn.user_id == user.id, CheckIn.day == today))
    is_new = ci is None
    if ci:
        for k, v in body.model_dump().items():
            setattr(ci, k, v)
    else:
        ci = CheckIn(user_id=user.id, day=today, **body.model_dump())
        db.add(ci)
    db.flush()
    # Nudge once per day: editing today's check-in doesn't send another.
    nudge = mentor.nudge_after_checkin(db, user, ci) if is_new else None
    log_event(db, user, "checkin", **body.model_dump(exclude={"note"}))
    db.commit()
    return {"checkin": checkin_out(ci),
            "nudge": {"id": nudge.id, "message": nudge.message} if nudge else None}


@app.get("/checkins")
def list_checkins(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(CheckIn).where(CheckIn.user_id == user.id).order_by(CheckIn.day.desc()).limit(30)).all()
    return [checkin_out(r) for r in rows[::-1]]


# ------------------------------------------------------------------ nudges

@app.get("/nudges")
def list_nudges(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Nudge).where(Nudge.user_id == user.id).order_by(Nudge.id.desc()).limit(10)).all()
    return [{"id": n.id, "message": n.message, "rating": n.rating, "created_at": n.created_at.isoformat()}
            for n in rows]


class RatingIn(BaseModel):
    helpful: bool


@app.post("/nudges/{nudge_id}/rate")
def rate_nudge(nudge_id: int, body: RatingIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    n = db.get(Nudge, nudge_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Nudge not found")
    n.rating = int(body.helpful)
    log_event(db, user, "nudge_rated", nudge_id=n.id, kind=n.kind, helpful=body.helpful)
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ notifications

def prefs_out(db: Session, user: User) -> dict:
    p = db.get(NotificationPref, user.id)
    devices = db.scalar(select(func.count()).select_from(PushToken).where(PushToken.user_id == user.id))
    return {
        "enabled": bool(p and p.enabled),
        "time": p.time if p else "20:00",
        "timezone": p.timezone if p else "UTC",
        "devices": devices,
        "push_configured": push.firebase_ready(),
    }


class PrefsIn(BaseModel):
    enabled: bool
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    timezone: str = Field(min_length=1, max_length=64)


@app.get("/notifications/prefs")
def get_prefs(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    return prefs_out(db, user)


@app.put("/notifications/prefs")
def set_prefs(body: PrefsIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    try:
        ZoneInfo(body.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(422, "Unknown time zone")
    p = db.get(NotificationPref, user.id)
    if not p:
        p = NotificationPref(user_id=user.id)
        db.add(p)
    if p.time != body.time:
        p.last_reminded_on = None  # a new time should still fire today
    p.enabled, p.time, p.timezone = body.enabled, body.time, body.timezone
    log_event(db, user, "reminder_prefs", enabled=body.enabled, time=body.time, timezone=body.timezone)
    db.commit()
    return prefs_out(db, user)


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=4096)


@app.post("/push/tokens")
def add_token(body: TokenIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    t = db.scalar(select(PushToken).where(PushToken.token == body.token))
    if t:
        t.user_id = user.id  # same browser, possibly a different account
    else:
        db.add(PushToken(user_id=user.id, token=body.token))
        log_event(db, user, "push_enabled")
    db.commit()
    return {"ok": True}


@app.post("/push/tokens/remove")
def remove_token(body: TokenIn, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    db.execute(delete(PushToken).where(PushToken.token == body.token, PushToken.user_id == user.id))
    db.commit()
    return {"ok": True}


@app.post("/notifications/test")
def test_notification(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    n = push.send_to_user(db, user.id, "test", "PeerPulse reminders are on",
                          "This is what your daily check-in reminder will look like.")
    db.commit()
    if n.status == "not_configured":
        raise HTTPException(503, "Push sending isn’t set up on the server yet (Firebase service account missing).")
    if n.status == "no_device":
        raise HTTPException(409, "Turn on reminders on this device first.")
    if n.status != "sent":
        raise HTTPException(502, "The notification couldn’t be delivered. Try turning reminders off and on.")
    return {"ok": True}


@app.post("/notifications/{nid}/opened")
def notification_opened(nid: int, user: User = Depends(consented_user), db: Session = Depends(get_db)):
    n = db.get(Notification, nid)
    if n and n.user_id == user.id and not n.opened_at:
        n.opened_at = datetime.now(timezone.utc)
        log_event(db, user, "notification_opened", id=n.id, kind=n.kind)
        db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ chat

class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


@app.get("/chat")
def chat_history(user: User = Depends(consented_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(ChatMessage).where(ChatMessage.user_id == user.id).order_by(ChatMessage.id)).all()
    return [{"role": m.role, "content": m.content} for m in rows[-100:]]


@app.post("/chat")
async def chat(body: ChatIn, user: User = Depends(consented_user)):
    user_id = user.id
    with SessionLocal() as db:
        db.add(ChatMessage(user_id=user_id, role="user", content=body.message.strip()))
        db.add(Event(user_id=user_id, type="chat_message", payload={"chars": len(body.message)}))
        db.commit()

    async def generate():
        parts: list[str] = []
        with SessionLocal() as db:
            u = db.get(User, user_id)
            async for chunk in mentor.stream_reply(db, u):
                parts.append(chunk)
                yield chunk
            db.add(ChatMessage(user_id=user_id, role="assistant", content="".join(parts)))
            db.commit()

    return StreamingResponse(generate(), media_type="text/plain; charset=utf-8")


# ------------------------------------------------------------------ researcher

@app.get("/admin/stats")
def admin_stats(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    parts = db.scalars(select(User).where(User.role == "participant")).all()
    out = []
    for u in parts:
        n_ci = db.scalar(select(func.count()).select_from(CheckIn).where(CheckIn.user_id == u.id))
        n_chat = db.scalar(select(func.count()).select_from(ChatMessage)
                           .where(ChatMessage.user_id == u.id, ChatMessage.role == "user"))
        n_dev = db.scalar(select(func.count()).select_from(Device).where(Device.user_id == u.id))
        series = [d for d in usage.daily_series(db, u.id, 30) if d["screen_h"] is not None]
        mean = lambda k: round(sum(d[k] for d in series) / len(series), 1) if series else None  # noqa: E731
        out.append({"participant_code": u.participant_code, "group": u.group,
                    "consented": u.consented_at is not None, "checkins": n_ci,
                    "avg_screen": mean("screen_h"), "avg_study": mean("study_h"),
                    "measured_days": sum(1 for d in series if d["source"] == "measured"),
                    "devices": n_dev, "chat_messages": n_chat,
                    "joined": u.created_at.date().isoformat()})
    return {
        "participants": out,
        "totals": {
            "participants": len(parts),
            "intervention": sum(1 for u in parts if u.group == "intervention"),
            "control": sum(1 for u in parts if u.group == "control"),
            "checkins": sum(p["checkins"] for p in out),
            "chat_messages": sum(p["chat_messages"] for p in out),
            "nudges_rated": db.scalar(select(func.count()).select_from(Nudge).where(Nudge.rating.is_not(None))),
        },
    }


EXPORTS = {
    "checkins": (CheckIn, ["day", "screen_hours", "social_hours", "study_hours", "hours_scope", "mood", "focus",
                           "note"]),
    "surveys": (SurveyResponse, ["instrument", "phase", "score", "answers", "created_at"]),
    "chat": (ChatMessage, ["role", "content", "created_at"]),
    "nudges": (Nudge, ["trigger", "kind", "message", "rating", "created_at"]),
    "notifications": (Notification, ["kind", "title", "status", "created_at", "opened_at"]),
    "events": (Event, ["type", "payload", "created_at"]),
    # Automatically measured minutes per category (laptop extension / Android app). No sites or app names.
    "usage": (UsageDaily, ["day", "source", "total_min", "social_min", "video_min", "games_min", "study_min",
                           "other_min", "updated_at"]),
    "devices": (Device, ["kind", "created_at", "last_seen_at"]),
}


@app.get("/admin/export/{table}.csv")
def export_csv(table: str, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Pseudonymised export: participant_code + group, never email or name."""
    if table not in EXPORTS:
        raise HTTPException(404, "Unknown table")
    model, cols = EXPORTS[table]
    rows = db.execute(select(User.participant_code, User.group, model)
                      .join(User, User.id == model.user_id).where(User.role == "participant")
                      .order_by(model.id)).all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["participant_code", "group", *cols])
    for code, group, obj in rows:
        vals = [getattr(obj, c) for c in cols]
        w.writerow([code, group, *[json.dumps(v) if isinstance(v, (dict, list)) else v for v in vals]])
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{table}.csv"'})
