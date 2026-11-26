"use client";

import { AnimatePresence, motion } from "motion/react";
import { Annoyed, ChevronRight, Frown, Laugh, Meh, MonitorSmartphone, NotebookPen, Smile, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LargeTitle, NavBar, Screen, TabBar } from "@/components/ios";
import { pressSpring, releaseSpring, spring } from "@/components/motion";
import { Button, ErrorText, Pressable, Segmented, Sheet, Slider, Spinner } from "@/components/ui";
import {
  api, ApiError, formatHours, timeAgo,
  type CheckIn, type DayData, type MeasuredToday, type Nudge, type UsageSummary,
} from "@/lib/api";
import { useMe } from "@/lib/useMe";

// Monochrome mood icons (1 = low, 5 = great).
const MOODS = [Frown, Annoyed, Meh, Smile, Laugh];
const MOOD_NAMES = ["Very low", "Low", "Okay", "Good", "Great"];

function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function avg(days: DayData[], key: "screen_h" | "social_h" | "study_h") {
  const vals = days.map((d) => d[key]).filter((v): v is number => v !== null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function streak(checkins: CheckIn[]) {
  const days = new Set(checkins.map((r) => r.day));
  let n = 0;
  const d = new Date();
  if (!days.has(localISO(d))) d.setDate(d.getDate() - 1); // today not logged yet doesn't break it
  while (days.has(localISO(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function sourcesLabel(sources: string[]) {
  const laptop = sources.includes("browser");
  const phone = sources.includes("android");
  return laptop && phone ? "laptop + phone" : phone ? "phone" : "laptop";
}

export default function TodayPage() {
  const { me } = useMe("app");
  const [checkins, setCheckins] = useState<CheckIn[] | null>(null);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [sheet, setSheet] = useState(false);

  const load = useCallback(async () => {
    const [c, s, n] = await Promise.all([
      api<CheckIn[]>("/checkins"),
      api<UsageSummary>("/usage/summary"),
      api<Nudge[]>("/nudges"),
    ]);
    setCheckins(c);
    setSummary(s);
    setNudges(n);
  }, []);

  useEffect(() => {
    if (!me?.consented) return;
    load().catch(() => {
      setCheckins([]);
      setSummary({ devices: 0, today: null, days: [] });
    });
    // Devices sync in the background: refresh the measured numbers every minute while open.
    const t = setInterval(() => api<UsageSummary>("/usage/summary").then(setSummary).catch(() => undefined), 60000);
    return () => clearInterval(t);
  }, [me, load]);

  // Opened from a notification (?n=<id>): record it for the engagement data, then tidy the URL.
  useEffect(() => {
    if (!me?.consented) return;
    const n = new URLSearchParams(window.location.search).get("n");
    if (n && /^\d+$/.test(n)) {
      api(`/notifications/${n}/opened`, { method: "POST" }).catch(() => undefined);
      window.history.replaceState(null, "", "/home");
    }
  }, [me]);

  const todayISO = localISO();
  const today = checkins?.find((c) => c.day === todayISO) ?? null;
  const todayData = summary?.days.find((d) => d.day === todayISO) ?? null;
  const week = useMemo(() => (summary?.days ?? []).slice(-7), [summary]);
  const measuredDays = (summary?.days ?? []).filter((d) => d.source?.startsWith("measured")).length;
  const pending = nudges.filter((n) => n.rating === null).slice(0, 3);
  const dateLine = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  async function rate(id: number, helpful: boolean) {
    setNudges((ns) => ns.map((n) => (n.id === id ? { ...n, rating: helpful ? 1 : 0 } : n)));
    await api(`/nudges/${id}/rate`, { body: { helpful } }).catch(() => undefined);
  }

  return (
    <>
      <NavBar title="Today" />
      <Screen>
        <LargeTitle title="Today" eyebrow={dateLine}>
          {me && (
            <p className="mt-0.5 text-[15px] text-label-2">
              {greeting()}
              {me.name ? `, ${me.name}` : ""}.
            </p>
          )}
        </LargeTitle>

        {!me || checkins === null || summary === null ? (
          <div className="flex justify-center pt-24">
            <Spinner />
          </div>
        ) : (
          <div className="px-4">
            {/* Today's check-in */}
            <Pressable
              onClick={() => setSheet(true)}
              className={`mt-2 flex w-full items-center gap-4 rounded-[16px] p-4 text-left ${today ? "bg-card" : "bg-blue text-white"}`}
            >
              {(() => {
                const Icon = today ? MOODS[today.mood - 1] : NotebookPen;
                return <Icon size={30} strokeWidth={1.8} aria-hidden className="shrink-0" />;
              })()}
              <span className="flex-1">
                <span className="headline block text-[17px]">{today ? "Today is logged" : "Log today’s check-in"}</span>
                <span className={`mt-0.5 block text-[15px] leading-[1.35] ${today ? "text-label-2" : "text-white/80"}`}>
                  {today
                    ? todayData?.screen_h != null
                      ? `${formatHours(todayData.screen_h)} screen · ${formatHours(todayData.social_h)} social · ${formatHours(todayData.study_h)} study`
                      : `Mood ${MOOD_NAMES[today.mood - 1].toLowerCase()} · focus ${today.focus} of 5`
                    : summary.today?.sources.includes("android")
                      ? "30 seconds: mood and focus. Screen time is measured for you."
                      : summary.today
                        ? "30 seconds: your phone’s time, mood and focus. Your laptop is measured."
                        : "30 seconds: screen time, study, mood and focus."}
                </span>
              </span>
              <ChevronRight size={20} className={today ? "text-label-3" : "text-white/80"} />
            </Pressable>

            {/* Measured automatically */}
            <MeasuredCard summary={summary} />

            {/* Nudges from Pulse */}
            <AnimatePresence initial={false}>
              {pending.map((n) => (
                <motion.div
                  key={n.id}
                  layout
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  className="mt-3 rounded-[16px] bg-card p-4"
                >
                  <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-label-2">From Pulse</p>
                  <p className="mt-1 text-[17px] leading-[1.4]">{n.message}</p>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="tinted" onClick={() => rate(n.id, true)}>
                      <ThumbsUp size={15} /> Helpful
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => rate(n.id, false)}>
                      <ThumbsDown size={15} /> Not really
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Last 7 days */}
            <motion.div layout transition={spring}>
              <h2 className="px-4 pb-1.5 pt-8 text-[13px] uppercase tracking-[0.02em] text-label-2">Last 7 days</h2>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Screen / day" value={avg(week, "screen_h")} />
                <Stat label="Social / day" value={avg(week, "social_h")} />
                <Stat label="Study / day" value={avg(week, "study_h")} />
                <Stat label="Day streak" value={streak(checkins)} plain />
              </div>
              <Chart days={summary.days} />
              {measuredDays > 0 && (
                <p className="px-4 pt-1.5 text-[13px] text-label-2">
                  Measured automatically on {measuredDays} of {summary.days.length} days; the rest are from your check-ins.
                </p>
              )}
            </motion.div>
          </div>
        )}
      </Screen>
      <TabBar />

      <CheckInSheet
        open={sheet}
        onClose={() => setSheet(false)}
        initial={today}
        measured={summary?.today ?? null}
        onSaved={async () => {
          setSheet(false);
          await load();
        }}
      />
    </>
  );
}

/** Today's automatically measured time, or an invitation to connect a device. */
function MeasuredCard({ summary }: { summary: UsageSummary }) {
  const m = summary.today;
  if (!m) {
    return (
      <motion.div whileTap={{ scale: 0.97, transition: pressSpring }} transition={releaseSpring} className="mt-3">
        <Link href="/settings" className="flex items-center gap-4 rounded-[16px] bg-card p-4">
          <MonitorSmartphone size={30} strokeWidth={1.8} className="shrink-0" />
          <span className="flex-1">
            <span className="headline block text-[17px]">
              {summary.devices ? "Waiting for your devices" : "Measure screen time automatically"}
            </span>
            <span className="mt-0.5 block text-[15px] leading-[1.35] text-label-2">
              {summary.devices
                ? "Today’s numbers appear after the first sync. Open the extension or app to sync now."
                : "Connect your laptop or Android phone in Settings."}
            </span>
          </span>
          <ChevronRight size={20} className="text-label-3" />
        </Link>
      </motion.div>
    );
  }
  const rows: [string, number][] = [
    ["Social media", m.social_only_h],
    ["Video & streaming", m.video_h],
    ["Games", m.games_h],
    ["Study", m.study_h],
    ["Other", m.other_h],
  ];
  return (
    <section className="mt-3 overflow-hidden rounded-[16px] bg-card">
      <div className="px-4 pb-2 pt-4">
        <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-label-2">Measured today</p>
        <p className="title mt-1 text-[28px] tabular-nums">{formatHours(m.screen_h)}</p>
        <p className="text-[13px] text-label-2">
          on your {sourcesLabel(m.sources)} · updated {timeAgo(m.updated_at)}
        </p>
      </div>
      {rows.map(([label, h]) => (
        <div key={label} className="ios-row relative flex min-h-[40px] items-center px-4 text-[15px]">
          <span className="flex-1">{label}</span>
          <span className="tabular-nums text-label-2">{formatHours(h)}</span>
        </div>
      ))}
    </section>
  );
}

function Stat({ label, value, plain = false }: { label: string; value: number | null; plain?: boolean }) {
  return (
    <div className="rounded-[16px] bg-card p-4">
      <div className="text-[13px] font-medium text-label-2">{label}</div>
      <div className="title mt-1 text-[28px] tabular-nums">{plain ? (value ?? "–") : formatHours(value)}</div>
    </div>
  );
}

function Chart({ days }: { days: DayData[] }) {
  const rows = days.filter((d) => d.screen_h !== null);
  const max = Math.max(8, ...rows.map((r) => r.screen_h ?? 0));
  return (
    <section className="mt-3 rounded-[16px] bg-card p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="headline text-[17px]">Last 14 days</h3>
        <div className="flex gap-4 text-[13px] text-label-2">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-label" />
            Screen
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-chart-2" />
            Study
          </span>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-[15px] text-label-2">Your first day will show up here.</p>
      ) : (
        <div className="mt-5 flex h-36 items-end gap-1.5" role="img" aria-label="Screen and study hours per day">
          {rows.map((r, i) => (
            <div key={r.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-[3px]">
                {[
                  { v: r.screen_h ?? 0, c: "bg-label", name: "screen" },
                  { v: r.study_h ?? 0, c: "bg-chart-2", name: "study" },
                ].map((b) => (
                  <motion.div
                    key={b.name}
                    title={`${r.day}: ${formatHours(b.v)} ${b.name}${r.source ? ` (${r.source})` : ""}`}
                    className={`w-full max-w-[12px] origin-bottom rounded-full ${b.c}`}
                    style={{ height: `${Math.max(3, (b.v / max) * 100)}%` }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ type: "spring", bounce: 0, visualDuration: 0.45, delay: i * 0.025 }}
                  />
                ))}
              </div>
              <span className="text-[11px] tabular-nums text-label-3">{Number(r.day.slice(8))}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Daily check-in. What it asks depends on what's measured:
 * - laptop + Android phone measured -> mood, focus, note only
 * - only the laptop measured (e.g. iPhone users) -> also phone hours, added to the laptop's
 * - nothing measured -> all hours, self-reported
 */
function CheckInSheet({
  open,
  onClose,
  initial,
  measured,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: CheckIn | null;
  measured: MeasuredToday | null;
  onSaved: () => void;
}) {
  const mode: "full" | "phone" | "none" = !measured ? "none" : measured.sources.includes("android") ? "full" : "phone";
  const [screen, setScreen] = useState(mode === "phone" ? 2 : 4);
  const [social, setSocial] = useState(mode === "phone" ? 1 : 2);
  const [study, setStudy] = useState(mode === "phone" ? 0 : 3);
  const [mood, setMood] = useState(3);
  const [focus, setFocus] = useState(3);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (!initial || initial.screen_hours === null) {
      setScreen(mode === "phone" ? 2 : 4);
      setSocial(mode === "phone" ? 1 : 2);
      setStudy(mode === "phone" ? 0 : 3);
    }
    if (initial) {
      if (initial.screen_hours !== null) setScreen(initial.screen_hours);
      if (initial.social_hours !== null) setSocial(initial.social_hours);
      if (initial.study_hours !== null) setStudy(initial.study_hours);
      setMood(initial.mood);
      setFocus(initial.focus);
      setNote(initial.note ?? "");
    }
  }, [open, initial, mode]);

  async function save() {
    if (mode !== "full" && social > screen) {
      setError(mode === "phone" ? "Phone social media time can’t be more than phone screen time." : "Social media time can’t be more than total screen time.");
      return;
    }
    setBusy(true);
    try {
      const hours =
        mode === "full"
          ? {}
          : { screen_hours: screen, social_hours: social, study_hours: study, hours_scope: mode === "phone" ? "phone" : "all" };
      await api("/checkins", { body: { ...hours, mood, focus, note: note.trim() || null } });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Today’s check-in">
      {measured && (
        <div className="rounded-[12px] bg-fill px-4 py-3">
          <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-label-2">
            Measured on your {sourcesLabel(measured.sources)}
          </p>
          <p className="mt-1 text-[15px] leading-[1.45]">
            {formatHours(measured.screen_h)} screen · {formatHours(measured.social_h)} social, video &amp; games ·{" "}
            {formatHours(measured.study_h)} study
          </p>
        </div>
      )}

      {mode === "full" ? (
        <p className="mt-3 text-[15px] text-label-2">Your screen time is measured for you. Just tell us how today felt.</p>
      ) : (
        <>
          <p className="mt-3 text-[15px] text-label-2">
            {mode === "phone"
              ? "Your laptop is measured. Add your phone’s time from its Screen Time page (rough numbers are fine)."
              : "Rough numbers are fine. Your phone’s Screen Time or Digital Wellbeing page has the exact figures."}
          </p>
          <div className="mt-5 space-y-5">
            <Slider
              label={mode === "phone" ? "Phone screen time" : "Total screen time (phone + laptop, not study)"}
              value={screen}
              onChange={setScreen}
            />
            <Slider label={mode === "phone" ? "Phone: social media, video & games" : "Social media, video & games"} value={social} onChange={setSocial} />
            <Slider label={mode === "phone" ? "Phone: focused study" : "Focused study"} value={study} onChange={setStudy} max={14} />
          </div>
        </>
      )}

      <div className="mt-5 space-y-5">
        <div>
          <p className="mb-2 text-[15px] text-label-2">Mood</p>
          <Segmented
            value={mood}
            onChange={setMood}
            options={MOODS.map((Icon, i) => ({
              value: i + 1,
              label: (
                <span className="flex justify-center" title={MOOD_NAMES[i]}>
                  <Icon size={20} strokeWidth={1.9} aria-label={MOOD_NAMES[i]} />
                </span>
              ),
            }))}
          />
        </div>
        <div>
          <p className="mb-2 text-[15px] text-label-2">How well could you focus?</p>
          <Segmented value={focus} onChange={setFocus} options={[1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }))} />
          <div className="mt-1 flex justify-between px-1 text-[12px] text-label-3">
            <span>Not at all</span>
            <span>Very well</span>
          </div>
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Anything on your mind? (optional)"
          className="w-full resize-none rounded-[12px] bg-fill p-4 text-[17px] placeholder:text-label-3 outline-none focus:ring-[3px] focus:ring-blue/40"
        />
        <ErrorText>{error}</ErrorText>
        <Button size="lg" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save check-in"}
        </Button>
      </div>
    </Sheet>
  );
}
