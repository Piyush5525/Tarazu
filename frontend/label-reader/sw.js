// Holds only this lab's own files, all of one build.
const NAME = "tarazu-v57-__BUILD__", FILES = ["/", "/app.js", "/worker.js", "/ort.mjs", "/ort.wasm", "/find.onnx", "/read.onnx", "/letters.json"];
// addAll failed on the large engine file in Chrome, so each file is read fully first.
async function keep(cache, file) {
  if (await cache.match(file)) return; // from an earlier try of this same build
  const r = await fetch(file, { cache: "no-store" });
  if (!r.ok) throw Error(file + " " + r.status);
  await cache.put(file, new Response(await r.arrayBuffer(), { headers: r.headers }));
}
self.addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then(async (c) => { for (const f of FILES) await keep(c, f); }).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => n.startsWith("tarazu-v57-") && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "GET" && u.origin === self.location.origin && FILES.includes(u.pathname)) e.respondWith(caches.open(NAME).then(async (c) => (await c.match(u.pathname)) ?? fetch(e.request)));
});
