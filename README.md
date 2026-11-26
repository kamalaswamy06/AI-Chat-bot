# PeerPulse

AI virtual peer-support platform for the PhD study on digital overdependence and academic performance.

- **frontend/**: Next.js web app with Apple-style interaction design (see `CLAUDE.md` for the rules)
- **backend/**: FastAPI API, database and the AI peer mentor "Pulse"
- **extension/**: Chrome/Edge extension that measures laptop screen time automatically
- **android/**: "PeerPulse Sync" Android app that measures phone screen time automatically
  (ready-made APK: `android/release/PeerPulse-Sync.apk`)

## Run it locally

**Easiest:** double-click `start-peerpulse.bat`. It opens the backend and frontend in two windows and then opens
the app in your browser. Close the two windows to stop it. (It serves the last build: after changing frontend code,
run `npm run build` in `frontend` first.)

Or by hand, in two terminals:

**1. Backend** (http://localhost:8000, API docs at /docs)

```bash
cd backend
# first time only: copy .env.example to .env, then fill in ANTHROPIC_API_KEY and ADMIN_EMAILS
.venv/Scripts/python -m uvicorn app.main:app --port 8000
# After changing code or .env, stop it (Ctrl+C) and run it again. Auto-reload hangs on this Windows setup.
```

**2. Frontend** (http://localhost:3000)

```bash
cd frontend
npm run build                         # after code changes
npm run start -- -p 3000 -H 0.0.0.0   # -H 0.0.0.0 = also reachable from the local network
```

## Use it from phones and other laptops (same Wi-Fi)

The web app forwards `/api/*` to the backend (`frontend/next.config.ts`), so everything uses **one address**: the
web app's. The backend only listens on this computer, and Windows Firewall already allows Node on private networks,
so no firewall change is needed.

- **Website:** `http://<this-computer's-IP>:3000` (the launcher prints it; currently `http://192.168.68.101:3000`).
- **Extension / Android app server address:** `http://<IP>:3000/api`. It's shown in *Settings → Connect a Device*.
  The APK in `android/release/` has it built in; rebuild with
  `gradlew assembleDebug -PpeerpulseServer=http://<IP>:3000/api` if the IP changes.
- **Limits of plain http:** browsers only allow push reminders on https (or `localhost`), so the reminder setting
  explains this instead. Everything else works. Some university or guest Wi-Fi networks block device-to-device
  traffic. If a phone can't open the address, try a home or hotspot network.
- The computer must stay on with both servers running.

## Accounts

- **Participants** register at `/signin?mode=register`. They give consent and are then
  randomised to the `intervention` or `control` group. Participants never see which group they are in.
- **Researchers**: put your email in `ADMIN_EMAILS` in `backend/.env` *before* registering with it. That account
  opens `/researcher`, which has study totals, a participant table and CSV exports.

## What each group gets

| | Intervention | Control |
|---|---|---|
| Daily check-ins, stats, chart | ✓ | ✓ |
| Chatbot | Pulse, personalised with their check-ins and SAS-SV score | Generic study assistant, no personal data |
| Nudges after risky check-ins | ✓ (rated helpful / not, which is the reward signal for the future bandit) | ✗ |
| Daily check-in reminder (optional) | ✓ | ✓ |

## Notifications (Firebase Cloud Messaging)

- Participants switch on **Daily reminder** on the Today page and pick a time. The backend checks every minute and
  sends a push at that local time, once a day, only if they haven't checked in yet.
- **iPhone:** web push only works after *Share → Add to Home Screen* and opening PeerPulse from the Home Screen.
- Sending needs the secret service-account key at `backend/firebase-service-account.json`
  (Firebase console → Project settings → Service accounts → Generate new private key). Never commit it.
- The web config lives in `frontend/.env.local`. `NEXT_PUBLIC_FIREBASE_VAPID_KEY` is optional but recommended.
- Push needs `localhost` or **https**: it won't work on a plain `http://` LAN or IP address.
- Run a single backend instance; each instance runs its own reminder loop.

## Automatic screen-time measurement

Students link a device with a 6-letter code from **Settings → Connect a Device** (valid 10 minutes). Each device
then uploads **only minutes per category per day** (social media, video & streaming, games, study, other): never
websites, app names, messages or anything typed. Category lists are on the device: `extension/categories.js` and
`android/app/src/main/java/org/peerpulse/sync/UsageCollector.java` (add your university's learning platforms).

| Student has | Measured automatically | Check-in asks for |
|---|---|---|
| Android phone + laptop | phone and laptop | mood and focus only |
| iPhone + laptop | laptop only (Apple doesn't allow other apps to read Screen Time) | phone hours, mood, focus. Both are added together |
| No device connected | nothing | all hours, mood, focus |

**Laptop extension (Chrome or Edge).** For testing: open `chrome://extensions` (or `edge://extensions`), turn on
*Developer mode*, click *Load unpacked*, choose the `extension` folder. Click the PeerPulse icon in the toolbar and
type the code. It counts only the active tab while the browser is in front, pauses after 60 s without input (unless
a video or audio is playing), syncs every 15 minutes, and has *Pause measuring* and *Disconnect* buttons. For the
study, publish it to the Chrome Web Store as *unlisted* (it also installs on Edge) so students can install it normally.

**Android app.** Install `android/release/PeerPulse-Sync.apk` on the phone (allow *Install unknown apps*). Open it,
tap *Open Usage Access Settings* and allow PeerPulse Sync, then type the code. It syncs about every hour and when
opened. To rebuild: `cd android`, then `gradlew assembleDebug` (with Android Studio's JDK), or open the folder in
Android Studio.

**Server address on devices.** Both default to a local test server: the extension to `http://localhost:8000`, and
the app to `http://10.0.2.2:8000` (the Android emulator's name for this computer). To test with a real phone on the
same Wi-Fi, start the backend with `--host 0.0.0.0`, allow port 8000 in Windows Firewall, and type
`http://<this-computer's-IP>:8000` in the app. **For the study**, host the backend on https, then set that address in
`extension/background.js` (`DEFAULT_SERVER`) and `extension/manifest.json` (`host_permissions`), and in
`android/app/build.gradle.kts` (`DEFAULT_SERVER`), set `cleartextTrafficPermitted="false"` in
`android/app/src/main/res/xml/network_security_config.xml`, and rebuild.

## Research data (CSV exports)

`checkins`, `usage` (measured minutes per category), `devices`, `chat`, `nudges`, `notifications` and `events` are all keyed by `participant_code` and
`group`, never by email or name. `notifications.opened_at` shows which reminders were opened. Withdrawing deletes
everything for that participant.

## Before the real study

- Replace the participant information and consent statements in `frontend/src/lib/study.ts` with your ethics-approved text.
- Use PostgreSQL (`DATABASE_URL` in `.env`) and host the app on a server your ethics approval allows.
- Chatbot provider (`backend/.env`): `LLM_PROVIDER=groq` with `GROQ_API_KEY` and `GROQ_MODEL` (currently
  `openai/gpt-oss-120b`; if Groq retires a model, the backend switches to an available one and logs it), or
  `LLM_PROVIDER=anthropic` with `ANTHROPIC_API_KEY` for Claude. Restart the backend after changing it.
- Chat messages, plus intervention students' check-in data, are sent to the chosen AI provider. Name the
  provider in the participant information sheet.
- Student files go in `data/` (git-ignored); never commit them.
