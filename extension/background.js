// PeerPulse Screen Time: measures active browsing time per category and uploads daily totals.
//
// Counting rules
// - Counts only while Chrome/Edge is the app in front, and only the active tab.
// - Stops after 60 s without keyboard/mouse input, unless the tab is playing sound (watching a video counts).
// - Stops when the screen is locked or the laptop sleeps (a single stretch is capped at 2 minutes).
// - Nothing is counted until the extension is linked to a PeerPulse account, or while paused.
// Privacy: websites are turned into a category here on the laptop. Only minutes per category are uploaded.

import { categorize, CATEGORIES } from "./categories.js";

// The PeerPulse web app's /api (it forwards to the backend). On other laptops on the same network the student types
// the address shown in PeerPulse → Settings → Connect a Device, e.g. http://192.168.68.101:3000/api.
const DEFAULT_SERVER = "http://localhost:3000/api";
const MAX_SEGMENT_S = 120;
const IDLE_S = 60;
const KEEP_DAYS = 14;

const DEFAULTS = { server: DEFAULT_SERVER, token: null, paused: false, buckets: {}, current: null, idle: "active",
  lastSync: null, syncError: null, studentName: null };

const empty = () => Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function state() {
  return chrome.storage.local.get(DEFAULTS);
}

/** Category of what the student is looking at right now, or null if nothing should be counted. */
async function activeCategory(idle) {
  if (idle === "locked") return null;
  const win = await chrome.windows.getLastFocused({ populate: false }).catch(() => null);
  if (!win || !win.focused || win.state === "minimized") return null; // another app is in front
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab || !tab.url) return null;
  if (idle === "idle" && !tab.audible) return null; // walked away (but videos/music keep counting)
  return categorize(tab.url);
}

// Updates are serialised so overlapping events can't double-count.
let chain = Promise.resolve();
function update(idleOverride) {
  chain = chain.then(() => doUpdate(idleOverride)).catch((e) => console.warn("PeerPulse update failed", e));
  return chain;
}

async function doUpdate(idleOverride) {
  const s = await state();
  const now = Date.now();
  const idle = idleOverride ?? s.idle;

  // 1. Close the current stretch and add it to its category.
  if (s.current) {
    const secs = Math.min(Math.max(0, (now - s.current.since) / 1000), MAX_SEGMENT_S);
    const key = dayKey(s.current.since);
    s.buckets[key] ??= empty();
    s.buckets[key][s.current.cat] += secs;
  }

  // 2. Start a new stretch if something should be counted now.
  const cat = s.token && !s.paused ? await activeCategory(idle) : null;
  const current = cat ? { cat, since: now } : null;

  // 3. Forget days older than two weeks.
  const cutoff = dayKey(now - KEEP_DAYS * 86400000);
  for (const k of Object.keys(s.buckets)) if (k < cutoff) delete s.buckets[k];

  await chrome.storage.local.set({ buckets: s.buckets, current, idle });
}

const toMin = (secs) => Math.round(secs / 6) / 10; // minutes, 1 decimal

async function sync() {
  await update();
  const s = await state();
  if (!s.token) return { ok: false, error: "Not linked" };
  const days = Object.keys(s.buckets).sort().slice(-7).map((day) => {
    const b = s.buckets[day];
    const total = CATEGORIES.reduce((sum, c) => sum + b[c], 0);
    return { day, total_min: toMin(total), social_min: toMin(b.social), video_min: toMin(b.video),
      games_min: toMin(b.games), study_min: toMin(b.study), other_min: toMin(b.other) };
  });
  if (!days.length) return { ok: true };
  try {
    const res = await fetch(`${s.server}/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Device ${s.token}` },
      body: JSON.stringify({ days }),
    });
    if (res.status === 401) {
      await chrome.storage.local.set({ token: null, current: null,
        syncError: "This laptop was disconnected from PeerPulse. Link it again with a new code." });
      return { ok: false, error: "Disconnected" };
    }
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    await chrome.storage.local.set({ lastSync: Date.now(), syncError: null });
    return { ok: true };
  } catch (e) {
    await chrome.storage.local.set({ syncError: "Couldn’t reach PeerPulse. It will try again automatically." });
    return { ok: false, error: String(e.message || e) };
  }
}

function deviceName() {
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/") ? "Edge" : ua.includes("OPR/") ? "Opera" : "Chrome";
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "laptop";
  return `${browser} on ${os}`;
}

async function pair(code, server) {
  server = (server || DEFAULT_SERVER).replace(/\/+$/, "");
  const res = await fetch(`${server}/devices/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, kind: "browser", name: deviceName() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Couldn’t link this laptop.");
  // Start counting from now: nothing measured before linking is ever uploaded.
  await chrome.storage.local.set({ server, token: data.token, studentName: data.name, paused: false,
    buckets: {}, current: null, lastSync: null, syncError: null });
  await update();
  await sync();
}

async function unlink() {
  const s = await state();
  if (s.token) {
    await fetch(`${s.server}/devices/self`, { method: "DELETE", headers: { Authorization: `Device ${s.token}` } }).catch(() => {});
  }
  await chrome.storage.local.set({ ...DEFAULTS, server: s.server });
}

// ---------------------------------------------------------------- wiring

function setup() {
  chrome.idle.setDetectionInterval(IDLE_S);
  chrome.alarms.create("tick", { periodInMinutes: 1 }); // keeps stretches short and accurate
  chrome.alarms.create("sync", { periodInMinutes: 15 });
  update();
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.tabs.onActivated.addListener(() => update());
chrome.tabs.onUpdated.addListener((_id, change) => {
  if (change.url || change.audible !== undefined || change.status === "complete") update();
});
chrome.windows.onFocusChanged.addListener(() => update());
chrome.idle.onStateChanged.addListener((s) => update(s));
chrome.alarms.onAlarm.addListener((a) => (a.name === "sync" ? sync() : update()));

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.type === "pair") await pair(msg.code, msg.server);
      else if (msg.type === "sync") await sync();
      else if (msg.type === "pause") {
        await update();
        await chrome.storage.local.set({ paused: !!msg.paused });
        await update();
      } else if (msg.type === "unlink") await unlink();
      else await update(); // "status": flush so the popup shows up-to-the-second numbers
      reply({ ok: true, state: await state() });
    } catch (e) {
      reply({ ok: false, error: String(e.message || e), state: await state() });
    }
  })();
  return true; // async reply
});
