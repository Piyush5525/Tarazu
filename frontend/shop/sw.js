// Keeps this lab usable without internet. Holds only the lab's own files.
const NAME = "tarazu-__LAB__-1", FILES = ["/", "/app.js", "/brain.js"], EXTRA = ["/model.json"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then(async (c) => { await c.addAll(FILES); await c.addAll(EXTRA).catch(() => {}); })));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "GET" && u.origin === self.location.origin && [...FILES, ...EXTRA].includes(u.pathname))
    e.respondWith(fetch(e.request).catch(async () => (await caches.open(NAME)).match(u.pathname)));
});
