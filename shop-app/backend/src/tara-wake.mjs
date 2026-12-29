/* "Hello Tara" and "Suno Tara" on the shop computer. Runs on this computer only: no cloud, nothing is saved.
     GET  /api/tara/wake            is the model ready, which version, how well it tested
     GET  /api/tara/wake/<file>     the model files, for phones that keep them offline
     POST /api/tara/wake/detect     16 kHz mono sound (WAV, or raw 16-bit) -> { heard, phrase: "hello" | "suno" | null, reply, language, score, at }
   Use inside the app:  import { wakeHandler } from "./tara-wake.mjs";  if (await wakeHandler(req, res)) return;
   Or by itself:        node src/tara-wake.mjs   (http://127.0.0.1:8787) */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const MODELS = process.env.TARA_WAKE_MODELS ?? path.join(here, "../../Tarazu_ML/System_B/B4_Wake_Word/model"), MAX = 16000 * 2 * 20; // 20 seconds of sound
const FILES = { "wake.json": "application/json", "speech_encoder.onnx": "application/octet-stream", "melspectrogram.onnx": "application/octet-stream", "embedding_model.onnx": "application/octet-stream", "tara-ear.js": "text/javascript", "worklet.js": "text/javascript" };
export const REPLY = { hello: ["Hello, I am listening", "en"], suno: ["Namaste, I am responding", "hi"] };
let loading;
const model = () => (loading ??= (async () => { const ort = require("onnxruntime-node"), { Detector } = require(path.join(MODELS, "tara-ear.js")), read = (f) => readFile(path.join(MODELS, f)); return Detector.load(ort, read, JSON.parse(await read("wake.json"))); })().catch((e) => { loading = undefined; throw e; }));

/* WAV or raw 16-bit little-endian -> samples. Anything else is refused with a clear reason. */
export function samples(buf) {
  if (buf.toString("latin1", 0, 4) !== "RIFF") { if (buf.length % 2) throw new RangeError("Raw sound must be 16-bit"); return new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)); }
  let at = 12, fmt;
  while (at + 8 <= buf.length) {
    const id = buf.toString("latin1", at, at + 4), n = buf.readUInt32LE(at + 4), b = at + 8;
    if (id === "fmt ") { if (b + 16 > buf.length) break; fmt = { kind: buf.readUInt16LE(b), ch: buf.readUInt16LE(b + 2), rate: buf.readUInt32LE(b + 4), bits: buf.readUInt16LE(b + 14) }; }
    if (id === "data") { if (!fmt || fmt.kind !== 1 || fmt.ch !== 1 || fmt.rate !== 16000 || fmt.bits !== 16) throw new RangeError("Send 16 kHz, one channel, 16-bit WAV"); const end = Math.min(buf.length, b + n), len = (end - b) & ~1; return new Int16Array(buf.buffer.slice(buf.byteOffset + b, buf.byteOffset + b + len)); }
    at = b + n + (n & 1);
  }
  throw new RangeError("This WAV file is broken");
}
let queue = Promise.resolve(); // one clip at a time: the detector remembers the last two seconds
export function detect(pcm) {
  const job = queue.then(async () => {
    const d = await model(); d.reset(); let best = 0, at = null, phrase = null; const x = new Float32Array(1280);
    for (let i = -12800; i < pcm.length + 9600; i += 1280) { for (let j = 0; j < 1280; j++) x[j] = pcm[i + j] ?? 0; const r = await d.push(x); best = Math.max(best, r.score); if (r.woke && at == null) { at = Math.max(0, (i + 1280) / 16000); phrase = r.phrase; } }
    return { heard: at != null, phrase, reply: phrase && REPLY[phrase][0], language: phrase && REPLY[phrase][1], score: +best.toFixed(3), at };
  }); queue = job.catch(() => {}); return job;
}
const body = (req) => new Promise((ok, no) => { const c = []; let n = 0; req.on("data", (d) => { if ((n += d.length) > MAX) { no(Object.assign(new RangeError("Sound is longer than 20 seconds"), { code: 413 })); req.pause(); } else c.push(d); }); req.on("end", () => ok(Buffer.concat(c))); req.on("error", no); });

export async function wakeHandler(req, res) {
  const url = new URL(req.url, "http://x").pathname; if (url !== "/api/tara/wake" && !url.startsWith("/api/tara/wake/")) return false;
  const send = (code, v, type = "application/json", extra = {}) => { res.writeHead(code, { "content-type": type, "x-content-type-options": "nosniff", ...extra }); res.end(type === "application/json" && !Buffer.isBuffer(v) ? JSON.stringify(v) : v); return true; };
  try {
    if (url === "/api/tara/wake" && req.method === "GET") { const j = JSON.parse(await readFile(path.join(MODELS, "wake.json"))), t = await readFile(path.join(MODELS, "results.json")).then(JSON.parse).catch(() => null); await model(); return send(200, { ready: true, phrases: j.phrases, version: j.version, threshold: j.threshold, tested: t, saves_sound: false }); }
    if (url === "/api/tara/wake/detect") { if (req.method !== "POST") return send(405, { error: "Use POST" }, undefined, { allow: "POST" }); const s = samples(await body(req)); if (s.length < 3200) return send(400, { error: "Sound is too short" }); return send(200, await detect(s)); }
    const f = url.slice("/api/tara/wake/".length); if (req.method === "GET" && Object.hasOwn(FILES, f)) { const p = path.join(MODELS, f), b = await readFile(p), tag = `"${createHash("sha256").update(b).digest("hex").slice(0, 16)}"`; await stat(p); if (req.headers["if-none-match"] === tag) return send(304, ""); return send(200, b, FILES[f], { etag: tag, "cache-control": "no-cache" }); }
    return send(404, { error: "Not found" });
  } catch (e) { if (e instanceof RangeError) return send(e.code === 413 ? 413 : 400, { error: e.message }, undefined, e.code === 413 ? { connection: "close" } : {}); console.error("tara-wake:", e.message); return send(503, { ready: false, error: "Hello Tara is not ready on this computer" }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.TARA_WAKE_PORT ?? 8787); createServer(async (q, r) => { if (!(await wakeHandler(q, r))) { r.writeHead(404); r.end(); } }).listen(port, "127.0.0.1", () => console.log(`Hello Tara is listening on http://127.0.0.1:${port}/api/tara/wake`));
}
