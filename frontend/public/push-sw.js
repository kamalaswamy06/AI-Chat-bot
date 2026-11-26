/* PeerPulse push service worker.
   The backend sends FCM *data* messages ({title, body, url, id}); this worker shows them and,
   on click, opens the app at that url (which records the notification as opened). */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const d = payload.data || payload.notification || payload;
  const title = d.title || "PeerPulse";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || "",
      icon: "/icon",
      badge: "/icon",
      tag: d.id ? `peerpulse-${d.id}` : "peerpulse",
      data: { url: d.url || "/home" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/home", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          try {
            await w.navigate(url);
          } catch {
            /* uncontrolled tab: just focus it */
          }
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
