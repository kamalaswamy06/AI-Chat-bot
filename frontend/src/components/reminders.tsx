"use client";

import { Bell, Clock, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { getPushState, registerDevice, type PushState } from "@/lib/push";
import { ListRow, ListSection } from "./ios";
import { Switch } from "./ui";

type Prefs = { enabled: boolean; time: string; timezone: string; devices: number; push_configured: boolean };

function timezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function formatTime(t: string) {
  return new Date(`1970-01-01T${t}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const BLOCKERS: Partial<Record<PushState, string>> = {
  insecure:
    "Reminders need a secure (https) connection, so they can’t be turned on over this local-network address. They’ll work once PeerPulse is hosted online.",
  "ios-install":
    "On iPhone, reminders need the app on your Home Screen: tap Share, then “Add to Home Screen”, and open PeerPulse from there.",
  unsupported: "This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari.",
  denied: "Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.",
};

/** "Notifications" section of Settings: daily check-in reminder for this participant and device. */
export function RemindersSection() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    Promise.all([api<Prefs>("/notifications/prefs"), getPushState()])
      .then(([p, s]) => {
        setPrefs(p);
        setState(s);
        // Device tokens rotate; quietly re-register when permission is already granted.
        if (p.enabled && s === "granted") registerDevice().catch(() => undefined);
      })
      .catch(() => undefined);
  }, []);

  if (!prefs || !state) return <ListSection header="Notifications"><ListRow icon={Bell} label="Daily Reminder" value="…" /></ListSection>;
  const blocker = BLOCKERS[state];
  const on = prefs.enabled && state === "granted";

  async function save(next: Partial<Pick<Prefs, "enabled" | "time">>) {
    const p = await api<Prefs>("/notifications/prefs", {
      method: "PUT",
      body: { enabled: next.enabled ?? prefs!.enabled, time: next.time ?? prefs!.time, timezone: timezone() },
    });
    setPrefs(p);
    return p;
  }

  async function toggle(v: boolean) {
    setMsg(null);
    setBusy(true);
    try {
      if (v) {
        await registerDevice();
        setState("granted");
      }
      const p = await save({ enabled: v });
      setMsg(v ? { text: `You’ll get a reminder at ${formatTime(p.time)} on days you haven’t checked in.` } : null);
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Something went wrong", error: true });
      setState(await getPushState());
    } finally {
      setBusy(false);
    }
  }

  async function changeTime(t: string) {
    if (!/^\d{2}:\d{2}$/.test(t)) return;
    try {
      const p = await save({ time: t });
      setMsg({ text: `Reminder moved to ${formatTime(p.time)}.` });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? e.message : "Couldn’t save", error: true });
    }
  }

  async function test() {
    setMsg(null);
    try {
      await api("/notifications/test", { method: "POST" });
      setMsg({ text: "Sent. It should appear in a few seconds." });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? e.message : "Couldn’t send", error: true });
    }
  }

  const footer =
    blocker ??
    (msg ? <span className={msg.error ? "text-red" : undefined}>{msg.text}</span> : null) ??
    (!prefs.push_configured ? "Sending starts once the server setup is finished." : null) ??
    "A nudge to log your check-in, only on days you haven’t yet.";

  return (
    <ListSection header="Notifications" footer={footer}>
      <ListRow icon={Bell} label="Daily Reminder">
        <Switch label="Daily reminder" checked={on} disabled={busy || !!blocker} onChange={toggle} />
      </ListRow>
      {on && (
        <>
          <ListRow icon={Clock} label="Time">
            <input
              type="time"
              value={prefs.time}
              onChange={(e) => changeTime(e.target.value)}
              aria-label="Reminder time"
              className="h-[34px] rounded-[8px] bg-fill px-2.5 text-[17px] tabular-nums outline-none focus:ring-[3px] focus:ring-blue/40"
            />
          </ListRow>
          <ListRow icon={Send} label="Send a Test Notification" tone="blue" onClick={test} />
        </>
      )}
    </ListSection>
  );
}
