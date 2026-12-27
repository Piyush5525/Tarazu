import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const types = new Map(
  Object.entries({
    "/": "text/html; charset=utf-8",
    "/lab.js": "text/javascript",
    "/sw.js": "text/javascript",
    "/product.js": "text/javascript",
    "/catalogue.json": "application/json",
    "/catalogue-licence.txt": "text/plain; charset=utf-8",
    "/sample.png": "image/png",
    "/reader.wasm": "application/wasm",
  }),
);
const server = createServer(async (req, res) => {
  const url = req.url.split("?")[0];
  if (!types.has(url) || req.method !== "GET") {
    res.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(".lab" + (url === "/" ? "/index.html" : url));
    res
      .writeHead(200, {
        "Content-Type": types.get(url),
        "Cache-Control": "no-cache",
        "Permissions-Policy": "camera=(self), microphone=()",
      })
      .end(bytes);
  } catch {
    res.writeHead(503).end("Run npm run baseline first.");
  }
});
// Each version has its own port: docs/VERSION_LINKS.md
server.listen(4183, "127.0.0.1", () =>
  console.log("Tarazu V3 lab  http://127.0.0.1:4183"),
);
