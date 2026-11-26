const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);

function fmt(secs) {
  if (secs > 0 && secs < 60) return "<1m";
  const m = Math.round(secs / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function render(s) {
  const linked = !!s.token;
  $("link").hidden = linked;
  $("linked").hidden = !linked;
  $("server").value = s.server;
  $("subtitle").textContent = linked
    ? `Linked${s.studentName ? ` to ${s.studentName}` : ""} · ${s.paused ? "paused" : "measuring"}`
    : "Screen time on this laptop";
  if (!linked) {
    if (s.syncError) $("link-error").textContent = s.syncError;
    return;
  }
  const b = s.buckets[todayKey()] || { social: 0, video: 0, games: 0, study: 0, other: 0 };
  for (const c of ["social", "video", "games", "study", "other"]) $(c).textContent = fmt(b[c]);
  $("total").textContent = fmt(b.social + b.video + b.games + b.study + b.other);
  $("pause").checked = !!s.paused;
  $("sync-status").textContent = s.syncError || (s.lastSync ? `Last synced ${ago(s.lastSync)}. Syncs every 15 minutes.` : "Not synced yet.");
}

async function refresh() {
  const r = await send({ type: "status" });
  render(r.state);
}

$("link-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("code").value.trim();
  if (code.replace(/[^a-z0-9]/gi, "").length < 6) {
    $("link-error").textContent = "Enter the 6-letter code from PeerPulse → Settings.";
    return;
  }
  const server = $("server").value.trim().replace(/\/+$/, "") || "http://localhost:3000/api";
  // A server other than localhost needs the student's permission to be contacted (asked once).
  try {
    const origin = new URL(server).origin + "/*";
    const granted = await chrome.permissions.contains({ origins: [origin] }) || (await chrome.permissions.request({ origins: [origin] }));
    if (!granted) throw new Error("Permission to contact the PeerPulse server was not given.");
  } catch (err) {
    $("link-error").textContent = err.message || "That server address isn’t valid.";
    return;
  }
  $("link-btn").disabled = true;
  $("link-error").textContent = "";
  const r = await send({ type: "pair", code, server });
  $("link-btn").disabled = false;
  if (!r.ok) $("link-error").textContent = r.error;
  render(r.state);
});

$("pause").addEventListener("change", async (e) => render((await send({ type: "pause", paused: e.target.checked })).state));
$("sync").addEventListener("click", async () => {
  $("sync-status").textContent = "Syncing…";
  render((await send({ type: "sync" })).state);
});
$("unlink").addEventListener("click", async () => {
  if ($("unlink").dataset.confirm !== "1") {
    $("unlink").dataset.confirm = "1";
    $("unlink").textContent = "Tap again to disconnect";
    return;
  }
  render((await send({ type: "unlink" })).state);
  $("unlink").dataset.confirm = "";
  $("unlink").textContent = "Disconnect This Laptop";
});

refresh();
setInterval(refresh, 5000); // live numbers while the popup is open
