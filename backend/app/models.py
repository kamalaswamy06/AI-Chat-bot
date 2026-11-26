from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # Pseudonymous ID used in every export - identity stays in this table only.
    participant_code: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    group: Mapped[str] = mapped_column(String(20))  # "intervention" | "control"
    role: Mapped[str] = mapped_column(String(20), default="participant")  # | "admin"
    display_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    consented_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class SurveyResponse(Base):
    __tablename__ = "survey_responses"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    instrument: Mapped[str] = mapped_column(String(40))  # e.g. "sas_sv"
    phase: Mapped[str] = mapped_column(String(20))  # "baseline" | "post"
    answers: Mapped[list] = mapped_column(JSON)
    score: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class CheckIn(Base):
    __tablename__ = "checkins"
    __table_args__ = (UniqueConstraint("user_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    # Self-reported hours. Empty when the student's devices measure them automatically (see UsageDaily).
    screen_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    social_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    study_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    # What the self-reported hours cover: "all" (whole day) or "phone" (phone only, because the
    # laptop is measured by the extension, e.g. iPhone users). Empty for older rows = "all".
    hours_scope: Mapped[str | None] = mapped_column(String(10), nullable=True)
    mood: Mapped[int] = mapped_column(Integer)  # 1-5
    focus: Mapped[int] = mapped_column(Integer)  # 1-5
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Device(Base):
    """A laptop browser extension or Android app linked to a participant with a pairing code."""

    __tablename__ = "devices"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # "browser" | "android"
    name: Mapped[str] = mapped_column(String(80))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)  # sha256 of the device token
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PairingCode(Base):
    """Short-lived code a participant types into the extension / Android app to link it."""

    __tablename__ = "pairing_codes"

    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class UsageDaily(Base):
    """Automatically measured minutes per category, per device and day. No sites or app names are stored."""

    __tablename__ = "usage_daily"
    __table_args__ = (UniqueConstraint("device_id", "day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    device_id: Mapped[int | None] = mapped_column(ForeignKey("devices.id", ondelete="SET NULL"), nullable=True)
    source: Mapped[str] = mapped_column(String(20))  # device kind, kept if the device is later unlinked
    day: Mapped[date] = mapped_column(Date)
    total_min: Mapped[float] = mapped_column(Float)
    social_min: Mapped[float] = mapped_column(Float)
    video_min: Mapped[float] = mapped_column(Float)
    games_min: Mapped[float] = mapped_column(Float)
    study_min: Mapped[float] = mapped_column(Float)
    other_min: Mapped[float] = mapped_column(Float)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Nudge(Base):
    __tablename__ = "nudges"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    trigger: Mapped[str] = mapped_column(String(60))  # which rule fired
    kind: Mapped[str] = mapped_column(String(30))  # intervention arm (bandit action)
    message: Mapped[str] = mapped_column(Text)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1 helpful / 0 not (bandit reward)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class NotificationPref(Base):
    """Daily check-in reminder settings (one row per participant)."""

    __tablename__ = "notification_prefs"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    time: Mapped[str] = mapped_column(String(5), default="20:00")  # local HH:MM
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")  # IANA name, e.g. Asia/Kolkata
    last_reminded_on: Mapped[date | None] = mapped_column(Date, nullable=True)


class PushToken(Base):
    """A Firebase Cloud Messaging registration token for one browser/device."""

    __tablename__ = "push_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token: Mapped[str] = mapped_column(String(4096), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Notification(Base):
    """Every notification we try to send, and whether it was opened (engagement measure)."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40))  # checkin_reminder | test | ...
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20))  # sent | failed | no_device | not_configured
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Event(Base):
    """Append-only research log of everything participants do."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(60))
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
