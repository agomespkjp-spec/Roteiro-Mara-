const CACHE_NAME = "roteiro-marau-offline-v1";
const APP_SHELL_URLS = [
  "./",
  "./index.html",
  "./index_4.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        APP_SHELL_URLS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((resp) => {
              if (resp && resp.ok) {
                return cache.put(url, resp.clone());
              }
            })
            .catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Não intercepta APIs externas dinâmicas (Open-Meteo e CSV de radares)
  // pois o próprio HTML já gerencia o fallback offline via localStorage e IndexedDB
  if (url.origin !== self.location.origin) {
    return;
  }

  // Estratégia Network-First com fallback garantido ao Cache para navegação e arquivos locais
  event.respondWith(
    fetch(req)
      .then((networkResp) => {
        if (networkResp && networkResp.ok) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, clone);
            if (req.mode === "navigate") {
              cache.put("./", networkResp.clone());
              cache.put("./index.html", networkResp.clone());
              cache.put("./index_4.html", networkResp.clone());
            }
          });
        }
        return networkResp;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedExact = await cache.match(req, { ignoreSearch: true });
        if (cachedExact) return cachedExact;

        if (req.mode === "navigate") {
          const fallback =
            (await cache.match("./index.html")) ||
            (await cache.match("./index_4.html")) ||
            (await cache.match("./"));
          if (fallback) return fallback;
        }

        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});
