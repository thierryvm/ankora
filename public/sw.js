// Service Worker Ankora V2 (v3.0) — Mode Hors-Ligne Complet + Background Sync + Notifications Push
const SW_VERSION = "ankora-v3-2026-12-12c";
const STATIC_CACHE = `ankora-static-${SW_VERSION}`;
const PAGE_CACHE = `ankora-pages-${SW_VERSION}`;

const PRECACHE_URLS = [
  "/manifest.json",
  "/icon.svg?v=2",
  "/apple-icon?v=2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Purge automatique de tous les anciens caches (V1, V2, versions précédentes)
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== PAGE_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({ type: "ANKORA_SW_UPDATED", version: SW_VERSION });
      }
    })()
  );
});

// Messages depuis l'application (ex. purge complète à la déconnexion)
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "ANKORA_CLEAR_CACHE") {
    event.waitUntil(caches.delete(PAGE_CACHE).catch(() => {}));
  }
});

// Stratégies de cache sécurisées pour une application financière :
// 1. JAMAIS de mise en cache des routes /api/* ni /auth/* ni requêtes non-GET
// 2. Cache-First pour les assets statiques immuables (/_next/static/*, icônes, polices, manifeste)
// 3. Network-First avec repli cache pour les pages HTML (permet d'ouvrir Ankora même en mode avion)
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Sécurité : ne jamais cacher les API ni l'authentification dans le Cache Storage du SW
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/_vercel/")
  ) {
    return;
  }

  // Assets statiques : Cache-First avec remplissage progressif
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/manifest.json" ||
    url.pathname.startsWith("/icon.svg") ||
    url.pathname.startsWith("/apple-icon") ||
    /\.(?:js|css|woff2?|svg|png|webp|ico)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(request, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          return cached || new Response("", { status: 504 });
        }
      })
    );
    return;
  }

  // Pages HTML (navigation) : Network-First avec repli hors-ligne automatique
  if (request.mode === "navigate") {
    event.respondWith(
      caches.open(PAGE_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok && networkRes.type === "basic") {
            cache.put(request, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const cached = (await cache.match(request)) || (await cache.match("/"));
          if (cached) return cached;
          return new Response(
            `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Ankora — Hors ligne</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050608;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:24px;text-align:center}.card{max-width:340px;padding:24px;border-radius:22px;background:#16181e;border:1px solid rgba(255,255,255,.1)}h1{margin:0 0 8px;font-size:18px}p{margin:0 0 18px;font-size:13px;color:#9a9da6;line-height:1.5}button{border:0;border-radius:999px;padding:10px 20px;background:#14b8a6;color:#fff;font-weight:600;font-size:13px}</style></head><body><div class="card"><h1>Mode hors ligne</h1><p>Ankora n&apos;a pas encore mis cette page en cache sur cet appareil. Reconnectez-vous une fois puis l&apos;accès hors ligne sera disponible.</p><button onclick="location.reload()">Réessayer</button></div></body></html>`,
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        }
      })
    );
  }
});

// Background Sync : demande à l'app de vider sa file d'attente IndexedDB dès le retour du réseau
self.addEventListener("sync", (event) => {
  if (event.tag === "ankora-offline-sync") {
    event.waitUntil(
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clients) => {
          for (const client of clients) {
            client.postMessage({ type: "ANKORA_TRIGGER_SYNC" });
          }
        })
    );
  }
});

// Notifications Push Web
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
