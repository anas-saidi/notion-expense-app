const CACHE_NAME = "expense-app-v6";
const SHELL_ASSETS = ["/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Only fingerprinted, public Next.js code/styles are safe to reuse without a round trip.
function fingerprintedAsset(request) {
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.headers.has("range")) return null;
  const match = url.pathname.match(/^\/_next\/static\/(?:chunks|css)\/(?:[^/]+\/)*[^/]*[a-f0-9]{16}\.(css|js)$/);
  return match ? match[1] : null;
}

function isImmutableAsset(response, extension) {
  if (!response?.ok || response.redirected || response.status !== 200) return false;
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const validType = extension === "css" ? type === "text/css" :
    type === "application/javascript" || type === "text/javascript";
  return validType && /(?:^|,)\s*immutable\s*(?:,|$)/i.test(response.headers.get("cache-control") || "");
}

async function loadFingerprint(event, extension) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  if (cache && !["reload", "no-cache", "no-store"].includes(request.cache)) {
    const cached = await cache.match(request).catch(() => null);
    if (isImmutableAsset(cached, extension)) return cached;
  }

  const response = await fetch(request);
  if (cache && request.cache !== "no-store" && isImmutableAsset(response, extension)) {
    event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Authenticated documents, API calls, and mutations always go to the network.
  // Caching a document can preserve a login redirect as the installed PWA shell.
  if (request.mode === "navigate" || request.url.includes("/api/") || request.method !== "GET") return;

  const extension = fingerprintedAsset(request);
  if (extension) {
    event.respondWith(loadFingerprint(event, extension));
    return;
  }

  // Other assets remain network-first, falling back to cache on failure.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        return response;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener("push", (event) => {
  if (event.data?.text() === "weekly-balance-check") {
    event.waitUntil(self.registration.showNotification("Time for a balance check", {
      body: "Compare your recorded balances with your actual balances.",
      tag: "finance-weekly-balance",
      icon: "/icon-192.png",
      data: { path: "/?check=balance", type: "weekly-balance-check" }
    }));
    return;
  }
  let message;
  try { message = event.data?.json(); } catch { message = null; }
  const title = typeof message?.title === "string" ? message.title.slice(0, 80) : "Couple Finance";
  const body = typeof message?.body === "string" ? message.body.slice(0, 180) : "Open the app to view the update.";
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: "/icon-192.png", data: { path: sameOriginPath(message?.path) },
  }));
});

function sameOriginPath(path) {
  if (typeof path !== "string" || !path.startsWith("/")) return "/";
  try {
    const url = new URL(path, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = sameOriginPath(event.notification.data?.path);
  const destination = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window" });
    if (event.notification.data?.type === "weekly-balance-check") {
      const active = windows.find(client => {
        const url = new URL(client.url);
        return url.origin === self.location.origin && url.pathname === "/" && !url.searchParams.has("check");
      });
      if (active) {
        await active.focus();
        active.postMessage({ type: "finance-weekly-balance-open" });
        return;
      }
    }
    const exact = windows.find(client => client.url === destination);
    if (exact) return exact.focus();
    return self.clients.openWindow(destination);
  })());
});
