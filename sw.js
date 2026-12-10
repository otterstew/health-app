// Offline shell. Bump SHELL_VERSION when any shell file changes, or phones keep the old page.
const SHELL_VERSION = "health-v1.5.1";
const SHELL = ["./", "index.html", "app.js", "lib/view.js", "lib/target.js", "lib/food.js", "lib/trends.js", "design/sunrise.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL_VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL_VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // data and photos always go to the network
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
