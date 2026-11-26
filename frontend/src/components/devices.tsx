"use client";

import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Laptop, Plus, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, API_URL, ApiError, timeAgo, type Device } from "@/lib/api";
import { ActionSheet, ListRow, ListSection } from "./ios";
import { spring } from "./motion";
import { Button, ErrorText, Sheet, Spinner } from "./ui";

/** "Connected Devices" section of Settings: linked laptop/Android phone, and linking a new one. */
export function DevicesSection() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [removing, setRemoving] = useState<Device | null>(null);

  const load = useCallback(() => api<Device[]>("/devices").then(setDevices).catch(() => setDevices([])), []);
  useEffect(() => {
    load();
  }, [load]);

  async function disconnect(d: Device) {
    setRemoving(null);
    await api(`/devices/${d.id}`, { method: "DELETE" }).catch(() => undefined);
    load();
  }

  return (
    <>
      <ListSection
        header="Connected devices"
        footer="Your laptop and Android phone measure screen time automatically. Only minutes per category are shared: never websites, app names or messages."
      >
        {devices === null ? (
          <ListRow label={<Spinner />} />
        ) : (
          devices.map((d) => (
            <ListRow
              key={d.id}
              icon={d.kind === "android" ? Smartphone : Laptop}
              label={d.name}
              detail={d.last_seen_at ? `Synced ${timeAgo(d.last_seen_at)}` : "Waiting for first sync"}
              chevron
              onClick={() => setRemoving(d)}
            />
          ))
        )}
        <ListRow icon={Plus} label="Connect a Device" tone="blue" onClick={() => setConnecting(true)} />
      </ListSection>

      <ConnectSheet
        open={connecting}
        known={devices ?? []}
        onClose={() => {
          setConnecting(false);
          load();
        }}
      />
      <ActionSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={removing ? `Disconnect ${removing.name}?` : undefined}
        message="It will stop measuring. Time already measured stays in the study."
        actions={removing ? [{ label: "Disconnect", destructive: true, onSelect: () => disconnect(removing) }] : []}
      />
    </>
  );
}

const STEPS = [
  {
    icon: Laptop,
    title: "Laptop (Chrome or Edge)",
    body: "Install the PeerPulse Screen Time extension, click its icon in the toolbar, and type the code.",
  },
  {
    icon: Smartphone,
    title: "Android phone",
    body: "Install the PeerPulse Sync app, allow Usage access, and type the code.",
  },
];

/** The address devices should use: this site's own /api (forwarded to the backend). */
function serverAddress() {
  if (typeof window === "undefined") return "";
  return API_URL.startsWith("http") ? API_URL : `${window.location.origin}${API_URL}`;
}

/** Shows a 6-letter pairing code and waits until the extension / Android app uses it. */
function ConnectSheet({ open, known, onClose }: { open: boolean; known: Device[]; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [linked, setLinked] = useState<Device | null>(null);
  const [error, setError] = useState("");

  const newCode = useCallback(async () => {
    setError("");
    setCode(null);
    try {
      const r = await api<{ code: string; expires_in: number }>("/devices/pairing-code", { method: "POST" });
      setCode(r.code);
      setExpiresAt(Date.now() + r.expires_in * 1000);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t make a code. Check your connection.");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setLinked(null);
    newCode();
  }, [open, newCode]);

  // Tick the countdown, and watch for the new device to appear.
  useEffect(() => {
    if (!open || linked) return;
    const knownIds = new Set(known.map((d) => d.id));
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      const list = await api<Device[]>("/devices").catch(() => null);
      const fresh = list?.find((d) => !knownIds.has(d.id));
      if (fresh) setLinked(fresh);
    }, 2500);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [open, linked, known]);

  const left = Math.max(0, Math.round((expiresAt - now) / 1000));
  const expired = !!code && left === 0;

  return (
    <Sheet open={open} onClose={onClose} title="Connect a Device">
      <AnimatePresence mode="wait" initial={false}>
        {linked ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={spring}
            className="flex flex-col items-center pb-2 pt-4 text-center"
          >
            <CircleCheck size={56} strokeWidth={1.6} />
            <p className="title mt-4 text-[22px]">{linked.name} is connected</p>
            <p className="mt-2 text-[15px] leading-[1.45] text-label-2">
              It now measures your screen time automatically. Numbers appear on Today after its first sync.
            </p>
            <div className="mt-6 w-full">
              <Button size="lg" onClick={onClose}>
                Done
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="code" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p className="text-[15px] leading-[1.45] text-label-2">Type this code into PeerPulse on the device you want to connect.</p>

            <div className="mt-5 flex flex-col items-center rounded-[16px] bg-fill py-6">
              {code ? (
                <span
                  className={`font-mono text-[40px] font-bold tracking-[0.18em] tabular-nums ${expired ? "text-label-3 line-through" : ""}`}
                  aria-label={`Pairing code ${code.split("").join(" ")}`}
                >
                  {code.slice(0, 3)} {code.slice(3)}
                </span>
              ) : (
                <Spinner className="py-4" />
              )}
              <span className="mt-2 text-[13px] text-label-2 tabular-nums">
                {!code ? "Making a code…" : expired ? "This code has expired" : `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
              </span>
            </div>
            <div className="mt-3 rounded-[12px] bg-fill px-4 py-2.5 text-center">
              <p className="text-[13px] text-label-2">Server address (if the device asks)</p>
              <p className="mt-0.5 select-all break-all font-mono text-[15px]">{serverAddress()}</p>
            </div>
            {expired && (
              <Button variant="tinted" size="lg" className="mt-3" onClick={newCode}>
                Get a New Code
              </Button>
            )}
            <div className="mt-2">
              <ErrorText>{error}</ErrorText>
            </div>

            <div className="mt-5 space-y-4">
              {STEPS.map((s) => (
                <div key={s.title} className="flex gap-3">
                  <span className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-[7px] bg-label text-white">
                    <s.icon size={17} strokeWidth={2.1} />
                  </span>
                  <div>
                    <p className="headline text-[15px]">{s.title}</p>
                    <p className="mt-0.5 text-[15px] leading-[1.4] text-label-2">{s.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[13px] leading-[1.45] text-label-2">
              iPhones don’t let apps read Screen Time, so on an iPhone you’ll keep entering your phone hours in the daily check-in.
              Your laptop can still be measured.
            </p>
            {code && !expired && (
              <p className="mt-4 flex items-center justify-center gap-2 pb-1 text-[13px] text-label-2">
                <Spinner /> Waiting for your device…
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
