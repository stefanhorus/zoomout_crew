// Jocul de la /game merge și fără internet: aici se păstrează pagina, codul și imaginile lui. Se ocupă doar de /game
// (scope-ul cu care e înregistrat în components/game/install.ts); restul site-ului trece pe lângă.

const CACHE = "zc-game-1";
const LIMIT = 160; // fișierele vechi, de la versiunile trecute, ies din listă

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("zc-game-") && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

const isPage = (url) => url.pathname.replace(/\/$/, "") === "/game";
const isFile = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/assets/v2/game/") || url.pathname === "/assets/logo.png" || (url.pathname === "/_next/image" && (url.searchParams.get("url") ?? "").startsWith("/assets/"));

async function store(request, response) {
  if (!response.ok || response.type !== "basic") return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - LIMIT))) await cache.delete(old);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (!isPage(url)) return;
    // întâi internetul, ca să vină mereu ultima versiune; fără el, pagina păstrată
    event.respondWith(
      fetch(request)
        .then((response) => {
          event.waitUntil(store(new Request("/game"), response.clone()));
          return response;
        })
        .catch(async () => (await caches.match("/game", { ignoreVary: true })) ?? Response.error())
    );
    return;
  }
  if (!isFile(url)) return;
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (kept) =>
        kept ??
        fetch(request).then((response) => {
          event.waitUntil(store(request, response.clone()));
          return response;
        })
    )
  );
});

// La prima vizită fișierele s-au încărcat înainte să existe service worker-ul: pagina îi trimite lista lor
self.addEventListener("message", (event) => {
  const list = Array.isArray(event.data?.keep) ? event.data.keep : [];
  event.waitUntil(
    Promise.all(
      list.map(async (address) => {
        const url = new URL(address, self.location.origin);
        if (url.origin !== self.location.origin || !(isPage(url) || isFile(url))) return;
        const request = new Request(isPage(url) ? "/game" : url.href);
        if (await caches.match(request, { ignoreVary: true })) return;
        const response = await fetch(request).catch(() => null);
        if (response) await store(request, response);
      })
    )
  );
});
