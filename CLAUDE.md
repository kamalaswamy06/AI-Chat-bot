# PeerPulse - AI virtual peer-support platform (PhD research)

- `backend/` - FastAPI + SQLAlchemy. Claude peer mentor in `app/mentor.py`. Run: `.venv/Scripts/python -m uvicorn app.main:app --port 8000` (restart it after code or .env changes; auto-reload hangs on this Windows setup)
- `frontend/` - Next.js (App Router) + Tailwind + `motion`. Run: `npm run dev`
- `extension/` - Chrome/Edge MV3 extension (laptop screen time) · `android/` - Java Android app "PeerPulse Sync" (phone screen time,
  build: `cd android && gradlew assembleDebug` with Android Studio's JDK). Both upload ONLY daily minutes per category
  to `POST /usage` with a device token from the pairing flow (`backend/app/usage.py`). Never upload sites/app names.
- Research rules: participants are blind to their group; exports use `participant_code` only, never email/name;
  every participant action is logged to the `events` table.

## UI

Every UI change follows `design.md` (iOS white theme, light only, plus the interaction and motion rules).
Use the tokens in `frontend/src/app/globals.css`, the iOS building blocks in `frontend/src/components/ios.tsx` (tab bar, nav bar, large titles, grouped lists, action sheet) and `frontend/src/components/ui.tsx`;
don't hard-code colours, durations or easing curves.

@design.md
