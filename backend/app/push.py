"""Push notifications through Firebase Cloud Messaging, and the daily check-in reminder."""

import logging
import os
from datetime import datetime, time as dtime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import CheckIn, Event, Notification, NotificationPref, PushToken, User

log = logging.getLogger("peerpulse.push")

# Secret service-account key: Firebase console -> Project settings -> Service accounts -> Generate new private key.
# FIREBASE_CREDENTIALS may be absolute or relative to the backend folder.
_cred = Path(os.getenv("FIREBASE_CREDENTIALS") or "firebase-service-account.json")
CREDENTIALS = _cred if _cred.is_absolute() else Path(__file__).resolve().parents[1] / _cred
REMINDER_WINDOW = timedelta(hours=3)  # if the server was down at the exact minute, still remind within 3h

_ready = False


def firebase_ready() -> bool:
    """True once the Admin SDK is initialised; False until the service-account file exists."""
    global _ready
    if _ready:
        return True
    if not CREDENTIALS.exists():
        return False
    import firebase_admin
    from firebase_admin import credentials

    try:
        firebase_admin.get_app()
    except ValueError:
        firebase_admin.initialize_app(credentials.Certificate(str(CREDENTIALS)))
    _ready = True
    return True


def tz_or_utc(name: str):
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


def send_to_user(db: Session, user_id: int, kind: str, title: str, body: str, path: str = "/home") -> Notification:
    """Send to every device the participant registered. Always logs a Notification row."""
    n = Notification(user_id=user_id, kind=kind, title=title, body=body, status="pending")
    db.add(n)
    db.flush()

    tokens = db.scalars(select(PushToken).where(PushToken.user_id == user_id)).all()
    if not tokens:
        n.status = "no_device"
    elif not firebase_ready():
        n.status = "not_configured"
    else:
        from firebase_admin import exceptions as fx
        from firebase_admin import messaging

        url = f"{path}{'&' if '?' in path else '?'}n={n.id}"  # lets the app record that it was opened
        # Data-only message: our service worker (frontend/public/push-sw.js) shows it, which works on
        # http://localhost too (FCM's own notification links require https).
        messages = [
            messaging.Message(
                token=t.token,
                data={"title": title, "body": body, "url": url, "id": str(n.id)},
                webpush=messaging.WebpushConfig(headers={"Urgency": "normal", "TTL": "43200"}),
            )
            for t in tokens
        ]
        try:
            result = messaging.send_each(messages)
        except fx.FirebaseError:
            log.exception("FCM send failed")
            n.status = "failed"
        else:
            for t, r in zip(tokens, result.responses):
                if not r.success:
                    log.warning("FCM token failed: %s", r.exception)
                    if isinstance(r.exception, (messaging.UnregisteredError, messaging.SenderIdMismatchError,
                                                fx.InvalidArgumentError)):
                        db.delete(t)  # device unsubscribed or token invalid
            n.status = "sent" if result.success_count else "failed"

    db.add(Event(user_id=user_id, type="notification_sent", payload={"id": n.id, "kind": kind, "status": n.status}))
    return n


def send_due_reminders() -> int:
    """Called every minute: remind participants at their chosen local time if they haven't checked in today."""
    sent = 0
    with SessionLocal() as db:
        rows = db.execute(
            select(NotificationPref, User)
            .join(User, User.id == NotificationPref.user_id)
            .where(NotificationPref.enabled.is_(True), User.consented_at.is_not(None))
        ).all()
        for pref, user in rows:
            tz = tz_or_utc(pref.timezone)
            now = datetime.now(tz)
            today = now.date()
            if pref.last_reminded_on == today:
                continue
            hh, mm = (int(x) for x in pref.time.split(":"))
            due = datetime.combine(today, dtime(hh, mm), tz)
            if not (due <= now < due + REMINDER_WINDOW):
                continue
            pref.last_reminded_on = today
            already = db.scalar(select(CheckIn.id).where(CheckIn.user_id == user.id, CheckIn.day == today))
            if already:
                continue
            first = f", {user.display_name}" if user.display_name else ""
            send_to_user(db, user.id, "checkin_reminder", f"Time for your check-in{first}",
                         "30 seconds: how did today go with your phone and your study?")
            sent += 1
        db.commit()
    return sent
