const NAME = "tarazu-local-baseline-v1-training1-gate7-v2a";
const urls = ["/", "/lab.js", "/reader.wasm", "/sample.png", "/product.js"];
// Only V2 product lookup needs these, so the barcode check works without them.
const extra = ["/catalogue.json", "/catalogue-licence.txt"];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(NAME).then(async (c) => {
      await c.addAll(urls);
      await c.addAll(extra).catch(() => {});
    }),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    [...urls, ...extra].includes(new URL(e.request.url).pathname) &&
    new URL(e.request.url).origin === self.location.origin
  )
    e.respondWith(
      fetch(e.request).catch(async () =>
        (await caches.open(NAME)).match(e.request),
      ),
    );
});
