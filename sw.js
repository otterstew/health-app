// Offline shell. Bump SHELL_VERSION when any shell file changes, or phones keep the old page.
const SHELL_VERSION = "health-v1.24.0";
const SHELL = ["./", "index.html", "app.js", "lib/view.js", "lib/target.js", "lib/food.js", "lib/recipe.js", "lib/habits.js", "lib/routine.js", "lib/trends.js", "lib/rings.js", "lib/watch.js", "lib/workouts-view.js", "lib/cards.js", "lib/activities.js", "design/sunrise.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL_VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL_VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // data and photos always go to the network
  // Network first, so a published change shows on the next open; the saved copy is only for offline.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(SHELL_VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then((hit) => hit || Response.error())));
});
