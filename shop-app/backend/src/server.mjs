/* The shop app and its backend on one address:  node backend/src/server.mjs   (http://localhost:8080)
     /                 the app, from frontend/
     /api/book/sync    the shop book, kept in data/ (book.mjs)
     /api/tara/wake    "Hello Tara", when its models are there (tara-wake.mjs)
   It answers only on this computer, and a phone reaches it through the USB cable (adb reverse). There is no login yet, so do not open it to a network.
   PORT, TARAZU_DATA: another port or data folder. TARA_EAR: a folder with the "Hello Tara" files, when they are not in frontend/ear/. */
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bookHandler } from './book.mjs';
import { FileStore } from './book-store.mjs';
import { wakeHandler } from './tara-wake.mjs';

const at = p => fileURLToPath(new URL('../../' + p, import.meta.url)), ROOT = at('frontend');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const EAR = ['wake.json', 'speech_encoder.onnx', 'melspectrogram.onnx', 'embedding_model.onnx', 'ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

export async function appServer({ data = at('data'), ear = process.env.TARA_EAR } = {}) {
  if (!existsSync(at('frontend/ledger/scanner-rules.js'))) throw Error('The app is not built yet. Run: npm run build:tara');
  const { eventProblem, mappingView, sameHeads, sameItem } = await import('../../frontend/ledger/scanner-rules.js');
  const store = new FileStore(data), book = bookHandler({ store, linkRules: { eventProblem, mappingView, sameHeads, sameItem } }); store.fileId('shop-1'); // a damaged file is found now, not at the first sale
  async function page(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); return res.end(); }
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    let file = resolve(ROOT, '.' + (path.endsWith('/') ? path + 'index.html' : path)); const name = path.slice(5);
    if (path.includes('\0') || !file.startsWith(ROOT + sep)) { res.writeHead(404); return res.end(); }
    if (ear && path === '/ear/' + name && EAR.includes(name) && !existsSync(file)) file = join(ear, name);
    try {
      const i = await stat(file); if (!i.isFile()) throw Error(); const tag = `"${i.size.toString(36)}-${Math.trunc(i.mtimeMs).toString(36)}"`, head = { etag: tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
      const b = await readFile(file); res.writeHead(200, { ...head, 'content-type': TYPE[extname(file)] ?? 'application/octet-stream', 'content-length': b.length }); res.end(req.method === 'HEAD' ? undefined : b);
    } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); }
  }
  return createServer(async (req, res) => {
    try {
      // other web pages open in the same browser must not reach the shop book
      const host = req.headers.host ?? '', from = req.headers.origin; if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || from && from !== 'http://' + host) { res.writeHead(403); return res.end(); }
      if (await book(req, res) || await wakeHandler(req, res)) return; if (req.url.startsWith('/api/')) { res.writeHead(404); return res.end(); }
      await page(req, res);
    } catch (e) { console.error('server:', e.message); if (!res.headersSent) res.writeHead(500); res.end(); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8080), data = process.env.TARAZU_DATA ?? at('data');
  try {
    const s = await appServer({ data }); s.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Is Tarazu running in another window?` : e.message); process.exit(1); });
    s.listen(port, '127.0.0.1', () => console.log(`Tarazu is ready: http://localhost:${port}\nThe shop book is kept in ${data}`));
  } catch (e) { console.error(e.message); process.exit(1); }
}
