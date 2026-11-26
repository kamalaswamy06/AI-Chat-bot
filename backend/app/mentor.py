"""The AI virtual peer mentor and the rule-based nudge engine.

The chat model is switchable with LLM_PROVIDER in backend/.env: "groq" or "anthropic" (Claude).
If it isn't set, Groq is used when GROQ_API_KEY is present, otherwise Claude.
"""

import logging
import os
import random
from collections.abc import AsyncIterator
from datetime import date

import anthropic
import groq
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import ChatMessage, CheckIn, Nudge, SurveyResponse, User
from .usage import daily_series

log = logging.getLogger("peerpulse.mentor")

PROVIDER = (os.getenv("LLM_PROVIDER") or ("groq" if os.getenv("GROQ_API_KEY") else "anthropic")).strip().lower()
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
MODEL = os.getenv("CLAUDE_MODEL", "claude-opus-5-5")
EFFORT = os.getenv("CLAUDE_EFFORT", "low")  # chat replies: low keeps them quick and cheap
HISTORY_TURNS = 20

_client: anthropic.AsyncAnthropic | None = None
_groq: groq.AsyncGroq | None = None


def client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic()
    return _client


def groq_client() -> groq.AsyncGroq:
    global _groq
    if _groq is None:
        _groq = groq.AsyncGroq()  # reads GROQ_API_KEY
    return _groq


# Groq retires models regularly. If GROQ_MODEL is gone, pick the first of these that the account can use.
GROQ_PREFERRED = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "moonshotai/kimi-k2-instruct",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "openai/gpt-oss-20b",
    "llama-3.1-8b-instant",
]
_SKIP = ("whisper", "tts", "guard", "playai", "orpheus", "compound", "qwen", "deepseek", "distil")


async def pick_groq_model() -> str:
    ids = [m.id for m in (await groq_client().models.list()).data if getattr(m, "active", True)]
    for name in GROQ_PREFERRED:
        if name in ids:
            return name
    usable = [i for i in ids if not any(s in i.lower() for s in _SKIP)]
    if not usable:
        raise RuntimeError("No usable Groq chat model available")
    return usable[0]


# ---------------------------------------------------------------- system prompts

SAFETY = """
Boundaries (always apply):
- You are not a therapist or doctor. Never diagnose addiction or any mental-health condition.
- If the student mentions self-harm, suicide, abuse or a crisis, respond with care, encourage them to \
contact their university counselling service or local emergency services right away, and do not \
continue with study advice in that reply.
- Keep replies short (usually under 120 words), warm and practical. Use plain language.

Formatting (the chat window only shows plain text, **bold** and simple "- " bullet lines):
- Write short paragraphs, with at most 4 bullet points.
- Never use tables, headings, code blocks, links or emoji.
- Mention only the one or two numbers that matter, not a day-by-day list.
"""

INTERVENTION_PROMPT = """You are "Pulse", a virtual peer mentor for university students, part of a \
PhD research study on digital overdependence and academic performance.

Talk like a supportive, slightly older fellow student - not a lecturer. Your two jobs:
1. Academic support: help the student plan, prioritise, understand topics and stay on track.
2. Healthy digital habits: notice patterns in their self-reported screen time, social media, focus \
and mood, and suggest small, specific, achievable changes (e.g. a 25-minute phone-free study block, \
moving the phone out of the bedroom, app timers). Celebrate improvements. Never shame or lecture.

When you refer to their data, be specific ("your social media dropped from 4h to 2.5h") and briefly \
explain why you are suggesting something, so the student understands your reasoning.
""" + SAFETY

CONTROL_PROMPT = """You are a helpful study assistant for university students. Answer academic \
questions, explain topics and help with study planning when asked. Do not comment on the \
student's phone or screen use unless they bring it up.
""" + SAFETY


def _h(v: float | None) -> str:
    return "?" if v is None else f"{v:.1f}".rstrip("0").rstrip(".")


def student_context(db: Session, user: User) -> str:
    """Summary of the student's own data - only given to the intervention group."""
    rows = daily_series(db, user.id, 14)
    sas = db.scalars(
        select(SurveyResponse)
        .where(SurveyResponse.user_id == user.id, SurveyResponse.instrument == "sas_sv")
        .order_by(SurveyResponse.created_at.desc())
    ).first()

    lines = [f"Student first name: {user.display_name or 'unknown'}", f"Today: {date.today():%A %d %B %Y}"]
    if sas:
        lines.append(f"Smartphone Addiction Scale (SAS-SV) baseline score: {sas.score:.0f} / 60 "
                     "(higher = more problematic use; ~31+ is commonly treated as high risk). "
                     "Do not quote this as a diagnosis.")
    if rows:
        lines.append("Last 14 days. Hours are measured automatically on the student's laptop/Android phone where "
                     "marked 'measured' (today's numbers are only so far today), otherwise self-reported. "
                     "Format: screen h / social media+video+games h / study h / mood 1-5 / focus 1-5")
        for r in rows:
            d = date.fromisoformat(r["day"])
            note = f' - note: "{r["note"]}"' if r["note"] else ""
            mood = r["mood"] if r["mood"] is not None else "?"
            focus = r["focus"] if r["focus"] is not None else "?"
            lines.append(f"  {d:%a %d %b}: {_h(r['screen_h'])} / {_h(r['social_h'])} / {_h(r['study_h'])} / "
                         f"{mood} / {focus} ({r['source'] or 'no hours'}){note}")
    else:
        lines.append("No data yet - gently encourage the student to log a check-in or connect a device.")
    return "\n".join(lines)


async def stream_reply(db: Session, user: User) -> AsyncIterator[str]:
    """Stream the mentor's reply to the conversation stored in the database."""
    history = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == user.id)
        .order_by(ChatMessage.id.desc())
        .limit(HISTORY_TURNS)
    ).all()[::-1]
    while history and history[0].role != "user":  # API needs the first turn to be the user's
        history = history[1:]
    messages = [{"role": m.role, "content": m.content} for m in history]

    prompt = INTERVENTION_PROMPT if user.group == "intervention" else CONTROL_PROMPT
    data = ("<student_data>\n" + student_context(db, user) + "\n</student_data>") if user.group == "intervention" else None

    stream = _stream_groq if PROVIDER == "groq" else _stream_claude
    async for text in stream(prompt, data, messages):
        yield text


async def _stream_groq(prompt: str, data: str | None, messages: list[dict]) -> AsyncIterator[str]:
    global GROQ_MODEL
    if not (os.getenv("GROQ_API_KEY") or "").strip():
        yield ("The mentor isn't connected yet: the server has no Groq API key. "
               "A researcher needs to set GROQ_API_KEY in backend/.env.")
        return
    system = prompt + (f"\n\n{data}" if data else "")

    async def start(model: str):
        extra = {}
        if model.startswith("openai/gpt-oss"):
            extra["reasoning_effort"] = "low"  # reasoning model: keep thinking short so chat stays fast
        return await groq_client().chat.completions.create(
            model=model,
            messages=[{"role": "system", "content": system}, *messages],
            stream=True,
            max_completion_tokens=2048,  # includes the model's hidden reasoning
            temperature=0.6,
            **extra,
        )

    try:
        try:
            stream = await start(GROQ_MODEL)
        except groq.NotFoundError:  # configured model retired: switch to an available one
            new_model = await pick_groq_model()
            log.warning("Groq model %s unavailable; using %s (set GROQ_MODEL to keep it)", GROQ_MODEL, new_model)
            GROQ_MODEL = new_model
            stream = await start(GROQ_MODEL)
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except groq.AuthenticationError:
        yield "The mentor isn't connected: the Groq API key in backend/.env was rejected."
    except groq.RateLimitError:
        yield "Lots of people are chatting right now. Please try again in a minute."
    except groq.APIConnectionError:
        yield "I couldn't reach the AI service. Check the server's internet connection."
    except groq.APIStatusError as e:
        log.exception("Groq API error")
        yield f"Something went wrong on the AI side ({e.status_code}). Please try again."
    except (groq.GroqError, RuntimeError) as e:
        log.exception("Groq error")
        yield f"The mentor couldn't start ({e.__class__.__name__}). Please try again later."


async def _stream_claude(prompt: str, data: str | None, messages: list[dict]) -> AsyncIterator[str]:
    system = [{"type": "text", "text": prompt, "cache_control": {"type": "ephemeral"}}]
    if data:
        system.append({"type": "text", "text": data})

    try:
        async with client().beta.messages.stream(
            model=MODEL,
            max_tokens=4000,
            system=system,
            messages=messages,
            output_config={"effort": EFFORT},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # if a safety classifier declines, the API retries on a fallback model
        ) as stream:
            async for text in stream.text_stream:
                yield text
            final = await stream.get_final_message()
            if final.stop_reason == "refusal":
                yield "\n\nSorry, I can't help with that one. Could you ask it another way?"
    except anthropic.AuthenticationError:
        yield ("The mentor isn't connected yet: the server has no Claude API key. "
               "A researcher needs to set ANTHROPIC_API_KEY in backend/.env.")
    except anthropic.RateLimitError:
        yield "Lots of people are chatting right now. Please try again in a minute."
    except anthropic.APIConnectionError:
        yield "I couldn't reach the AI service. Check the server's internet connection."
    except anthropic.APIStatusError as e:
        log.exception("Claude API error")
        yield f"Something went wrong on the AI side ({e.status_code}). Please try again."
    except (anthropic.AnthropicError, TypeError) as e:
        # The SDK raises TypeError before sending when no credentials are configured at all.
        if isinstance(e, TypeError) and "authentication" not in str(e):
            raise
        log.warning("Claude not configured: %s", e)
        yield ("The mentor isn't connected yet: the server has no Claude API key. "
               "A researcher needs to set ANTHROPIC_API_KEY in backend/.env.")


# ---------------------------------------------------------------- nudges

# Intervention arms. Picked at random for now and rated by students, which logs
# (context, arm, reward) tuples - the training data for the contextual bandit later.
NUDGE_ARMS = {
    "reflection": "Take ten seconds: what pulled you onto your phone the most yesterday, and was it worth it?",
    "goal": "Try one phone-free 25-minute study block today. Put the phone in another room and set a timer.",
    "social_proof": "Students who log their screen time for a week often cut it by an hour a day without trying hard.",
    "tip": "Turn on grayscale or app timers for your top two social apps today - it makes scrolling less sticky.",
    "praise": "Nice work - your numbers are moving the right way. Keep the streak going today!",
}


def nudge_after_checkin(db: Session, user: User, ci: CheckIn) -> Nudge | None:
    """Fire a nudge when today's data shows a risk pattern (intervention group only).
    Uses hours measured on the student's devices when available, otherwise the self-reported ones."""
    if user.group != "intervention":
        return None

    series = daily_series(db, user.id, 8)
    today = next((d for d in series if d["day"] == ci.day.isoformat()), None)
    screen = today["screen_h"] if today else ci.screen_hours
    social = today["social_h"] if today else ci.social_hours
    study = today["study_h"] if today else ci.study_hours
    prev = [d["screen_h"] for d in series if d["day"] < ci.day.isoformat() and d["screen_h"] is not None]
    avg_screen = sum(prev) / len(prev) if prev else None

    trigger = None
    if social is not None and social >= 4:
        trigger = "social_4h_plus"
    elif screen is not None and screen >= 8:
        trigger = "screen_8h_plus"
    elif study is not None and screen is not None and study < 1 and screen >= 5:
        trigger = "low_study_high_screen"
    elif ci.focus <= 2:
        trigger = "low_focus"
    elif avg_screen is not None and screen is not None and screen <= avg_screen - 1:
        trigger = "improving"

    if trigger is None:
        return None
    kind = "praise" if trigger == "improving" else random.choice([k for k in NUDGE_ARMS if k != "praise"])
    nudge = Nudge(user_id=user.id, trigger=trigger, kind=kind, message=NUDGE_ARMS[kind])
    db.add(nudge)
    return nudge
