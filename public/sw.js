const CACHE_NAME = "expense-app-v5";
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

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Authenticated documents, API calls, and mutations always go to the network.
  // Caching a document can preserve a login redirect as the installed PWA shell.
  if (request.mode === "navigate" || request.url.includes("/api/") || request.method !== "GET") return;

  // App shell — network first, fall back to cache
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
    const exact = windows.find(client => client.url === destination);
    if (exact) return exact.focus();
    return self.clients.openWindow(destination);
  })());
});
