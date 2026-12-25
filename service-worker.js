const CACHE_NAME = "darkscan-ai-v4";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/privacy.html",
  "/about.html",
  "/guide.html",
  "/faq.html",
  "/manifest.json",
  "/icon-193.png",
  "/icon-513.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          const res = await fetch(asset, { cache: "reload" });
          if (res && res.ok) {
            await cache.put(asset, res.clone());
          }
        } catch (_) {
          // Skip missing/unreachable asset so install doesn't abort
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cache fallback
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(event.request, { ignoreSearch: true })) ||
            (await cache.match("/index.html")) ||
            (await cache.match("/privacy.html")) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Static assets (CSS/JS/images): stale-while-revalidate / cache-first with safe fallback
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(event.request, { ignoreSearch: true });

      const networkPromise = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkResponse = await networkPromise;
      return networkResponse || new Response("", { status: 504, statusText: "Offline" });
    })()
  );
});
