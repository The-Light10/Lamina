// Conserva la versione web di Lamina per quando in pista non c'è rete. Vale solo per la pagina /web.
const CACHE = "lamina-web-1";
const PAGE = new URL("web", self.registration.scope.replace(/web$/, "")).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch(PAGE, { cache: "reload" });
      if (!page.ok) throw new Error("pagina non disponibile");
      const html = await page.clone().text();
      await cache.put(PAGE, page);
      const files = new Set([...html.matchAll(/(?:src|href)="([^"]*\/_next\/static\/[^"]+)"/g)].map((m) => new URL(m[1], PAGE).href));
      for (const file of files) await cache.add(file).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith("lamina-web-") && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  // I file con il nome che cambia a ogni versione non scadono mai.
  if (url.pathname.includes("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(async (hit) => {
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
        return response;
      }),
    );
  } else if (request.mode === "navigate") {
    // Prima la rete, ma con il segnale di montagna non si aspetta all'infinito.
    event.respondWith(
      (async () => {
        const saved = await caches.match(PAGE);
        const fresh = fetch(request).then(async (response) => {
          if (response.ok) await (await caches.open(CACHE)).put(PAGE, response.clone());
          return response;
        });
        if (!saved) return fresh;
        const late = new Promise((done) => setTimeout(() => done(saved), 4000));
        return Promise.race([fresh, late]).catch(() => saved);
      })(),
    );
  }
});
