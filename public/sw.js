// Service Worker Ankora V2 (v2.2) — Purge automatique des anciens caches V1 & Notifications Push
const SW_VERSION = "ankora-v2-2026-12-07-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Supprimer tous les anciens caches (V1 ou versions précédentes) pour garantir le code le plus récent
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      await self.clients.claim();
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({ type: "ANKORA_SW_UPDATED", version: SW_VERSION });
      }
    })()
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Ankora · Rappel budget",
    body: "Vous avez un rappel de virement ou d'échéance à consulter.",
    url: "/",
    tag: "ankora-reminder",
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/apple-icon?v=2",
      badge: "/apple-icon?v=2",
      tag: payload.tag || "ankora-reminder",
      data: { url: payload.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
