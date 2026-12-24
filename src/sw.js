const NAME = "tarazu-local-baseline-v1-training1-gate6";
const urls = ["/", "/lab.js", "/reader.wasm", "/sample.png"];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(urls))),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    urls.includes(new URL(e.request.url).pathname) &&
    new URL(e.request.url).origin === self.location.origin
  )
    e.respondWith(
      fetch(e.request).catch(async () =>
        (await caches.open(NAME)).match(e.request),
      ),
    );
});
