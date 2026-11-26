// Same-origin "/api" (forwarded to the backend by next.config.ts) works on localhost, the local network and
// behind any https host. Set NEXT_PUBLIC_API_URL only if the backend lives on a different domain.
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

const TOKEN_KEY = "peerpulse.token";

export type Me = {
  email: string;
  name: string | null;
  participant_code: string;
  role: "participant" | "admin";
  consented: boolean;
  baseline_done: boolean;
  group: string | null;
};

export type CheckIn = {
  day: string;
  // Self-reported hours: empty when devices measure everything; phone-only when hours_scope is "phone".
  screen_hours: number | null;
  social_hours: number | null;
  study_hours: number | null;
  hours_scope: "all" | "phone";
  mood: number;
  focus: number;
  note: string | null;
};

export type Nudge = { id: number; message: string; rating: number | null; created_at: string };

/** A laptop (browser extension) or Android phone linked for automatic measurement. */
export type Device = {
  id: number;
  kind: "browser" | "android";
  name: string;
  created_at: string;
  last_seen_at: string | null;
};

/** One day: measured hours where available, otherwise self-reported, plus mood/focus from the check-in. */
export type DayData = {
  day: string;
  screen_h: number | null;
  social_h: number | null;
  study_h: number | null;
  source: "measured" | "measured+self-report" | "self-report" | null;
  mood: number | null;
  focus: number | null;
  note: string | null;
  checked_in: boolean;
};

export type MeasuredToday = {
  screen_h: number;
  social_h: number; // social media + video + games
  social_only_h: number;
  video_h: number;
  games_h: number;
  study_h: number;
  other_h: number;
  sources: ("browser" | "android")[];
  updated_at: string;
};

export type UsageSummary = { devices: number; today: MeasuredToday | null; days: DayData[] };

/** "2h 05m", "45m", "<1m" */
export function formatHours(h: number | null | undefined): string {
  if (h === null || h === undefined) return "–";
  const m = Math.round(h * 60);
  if (h > 0 && m < 1) return "<1m";
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago" */
export function timeAgo(iso: string | null): string {
  if (!iso) return "never";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode) */
  }
}

function headers(json = true): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  const t = getToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function fail(res: Response): Promise<never> {
  if (res.status === 401) setToken(null);
  let msg = `Request failed (${res.status})`;
  try {
    const body = await res.json();
    if (typeof body.detail === "string") msg = body.detail;
    else if (Array.isArray(body.detail)) msg = body.detail[0]?.msg ?? msg;
  } catch {
    /* not JSON */
  }
  throw new ApiError(res.status, msg);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: headers(),
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can’t reach the server. Is the backend running?");
  }
  if (!res.ok) await fail(res);
  return res.json() as Promise<T>;
}

/** Streams the mentor's reply, calling onText with each chunk. */
export async function streamChat(message: string, onText: (chunk: string) => void): Promise<void> {
  const res = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ message }),
  });
  if (!res.ok || !res.body) await fail(res);
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onText(decoder.decode(value, { stream: true }));
  }
}

/** Researcher CSV export (needs the auth header, so it can't be a plain link). */
export async function downloadCsv(table: string) {
  const res = await fetch(`${API_URL}/admin/export/${table}.csv`, { headers: headers(false) });
  if (!res.ok) await fail(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `peerpulse-${table}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
