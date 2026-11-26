import logging
import os
import re
from urllib.parse import quote, unquote

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()


_PG_URL = re.compile(r"^(postgres(?:ql)?(?:\+\w+)?://)([^:/@]+):(.*)@([^@/]+)(/.*)?$")


def _normalise(url: str) -> str:
    """Accept the URI exactly as Supabase shows it: use the psycopg 3 driver and URL-encode the password,
    so passwords containing @ # / % ? work without manual encoding."""
    m = _PG_URL.match(url)
    if m:
        _, user, password, host, rest = m.groups()
        url = f"postgresql+psycopg://{user}:{quote(unquote(password), safe='')}@{host}{rest or ''}"
    else:
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                url = "postgresql+psycopg://" + url[len(prefix):]
    return url


_raw = os.getenv("DATABASE_URL", "").strip()
if "[YOUR-PASSWORD]" in _raw or "[REGION]" in _raw:
    logging.getLogger("peerpulse.db").warning(
        "DATABASE_URL still contains a placeholder - using local SQLite until the real password is filled in."
    )
    _raw = ""

# SQLite for local development; DATABASE_URL = the Supabase session-pooler URI for the study.
DATABASE_URL = _normalise(_raw or "sqlite:///./peerpulse.db")
IS_SQLITE = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if IS_SQLITE else {},
    pool_pre_ping=True,  # survive pooler/idle disconnects
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
