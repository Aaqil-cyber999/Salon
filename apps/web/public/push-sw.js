/* Appointment reminders: push handlers imported by the generated service
 * worker (see workbox.importScripts in vite.config.ts). Kept as a plain file
 * so a Workbox update can never overwrite the handlers. */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    /* Plain-text or empty payloads still show a generic reminder. */
  }
  const title = data.title || "bookbarber.lk";
  const options = {
    body: data.body || "You have an appointment reminder.",
    tag: data.tag || "booking-reminder",
    data: { url: data.url || "./" },
    icon: "pwa-192x192.png",
    badge: "pwa-192x192.png",
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : "./",
    self.registration.scope,
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        for (const client of windows) {
          if (client.url === target && "focus" in client) return client.focus();
        }
        return self.clients.openWindow(target);
      }),
  );
});
