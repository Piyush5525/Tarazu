// Proves that one camera frame counts once. Drives a built lab in hidden
// Chrome with made-up videos whose frames carry a printed frame number, so
// "the same frame again" is known and not guessed. Not a phone test.
//   node tools/check-v3-frames.mjs                    regression check of .lab
//   node tools/check-v3-frames.mjs --lab <folder>     the same on another build
//   ... --mode difficult      with that way of reading
//   ... --old-browser         as if the browser had no frame timestamps
//   ... --compare out.json --scenes a,b --fps 15,30   timings and results
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";

const option = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const LAB = option("lab", ".lab"), COMPARE = option("compare", null), MODE = option("mode", null), OLD = process.argv.includes("--old-browser");
const CHROME = process.env.CHROME ?? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!CHROME) throw Error("Chrome not found. Set CHROME to its path.");
const work = mkdtempSync(join(tmpdir(), "tarazu-v3-")), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await prepareZXingModule({ overrides: { wasmBinary: readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/writer/zxing_writer.wasm")) }, fireImmediately: true });

const W = 1280, H = 720, A = "8909081007224", B = "8901491981682", R = "90162602";
let seed = 7;
const noise = () => ((seed = (seed * 48271) % 2147483647) % 41) - 20;
/** codes: [{ text, format, x, y, bar, turn, cut, blur }] drawn once; the picture then stands still. */
async function picture(codes, { grain = 0, dim = 1 } = {}) {
  const y = new Float32Array(W * H).fill(225);
  for (const { text, format = "EAN13", x = 640, y: cy = 330, bar = 4, high = 220, turn = 0, cut = 0, blur = 0 } of codes) {
    const { symbol } = await writeBarcode(text, { format });
    const wide = symbol.width * bar, cos = Math.cos((turn * Math.PI) / 180), sin = Math.sin((turn * Math.PI) / 180);
    for (let py = 0; py < 640; py++) for (let px = 0; px < W; px++) {
      const dx = px - x, dy = py - cy, u = dx * cos + dy * sin + wide / 2, v = -dx * sin + dy * cos;
      if (u < cut * wide || u >= wide || Math.abs(v) > high / 2) continue;
      let sum = 0, n = 0;
      for (let k = -blur; k <= blur; k++) { const m = Math.floor((u + k) / bar); if (m >= 0 && m < symbol.width) { sum += symbol.data[m]; n++; } }
      y[py * W + px] = 25 + (200 * (n ? sum / n : 255)) / 255;
    }
  }
  return Buffer.from(Uint8ClampedArray.from(y, (v) => v * dim + (grain ? (noise() * grain) / 20 : 0)));
}
async function clip(file, fps, count, pictureAt) {
  const grey = Buffer.alloc((W * H) / 2, 128), out = [Buffer.from(`YUV4MPEG2 W${W} H${H} F${fps}:1 Ip A1:1 C420\n`)];
  for (let n = 0; n < count; n++) {
    const y = Buffer.from(pictureAt(n));
    for (let k = 0; k < 12; k++) for (let r = 650; r < 710; r++) y.fill(((n + 1) >> k) & 1 ? 16 : 235, r * W + 100 + k * 60, r * W + 160 + k * 60);
    out.push(Buffer.from("FRAME\n"), y, grey);
  }
  writeFileSync(file, Buffer.concat(out));
}
const blank = await picture([]);
/** name: [codes that may be opened, picture of frame n, frames in the clip] */
const SCENES = {
  steady: async () => { const p = await picture([{ text: A }]); return [A, () => p]; },
  "steady short code": async () => { const p = await picture([{ text: R, format: "EAN8" }]); return [R, () => p]; },
  slanted: async () => { const p = await picture([{ text: A, turn: 22 }]); return [A, () => p]; },
  small: async () => { const p = await picture([{ text: A, bar: 2, high: 90 }]); return [A, () => p]; },
  "dim and grainy": async () => { const p = await Promise.all([0, 1, 2, 3].map(() => picture([{ text: A }], { dim: 0.35, grain: 20 }))); return [A, (n) => p[n % 4]]; },
  // Readable for one frame in three, like a hand that shakes.
  shaky: async () => { const p = await picture([{ text: A }]), bad = await picture([{ text: A, blur: 9 }]); return [A, (n) => (n % 3 === 0 ? p : bad)]; },
  "too blurred": async () => { const p = await picture([{ text: A, blur: 9 }]); return [null, () => p]; },
  "cut off": async () => { const p = await picture([{ text: A, cut: 0.25 }]); return [null, () => p]; },
  blank: async () => [null, () => blank],
  "two packets": async () => { const p = await picture([{ text: A, x: 320 }, { text: B, x: 940 }]); return [null, () => p]; },
  "two packets one unreadable": async () => { const p = await picture([{ text: A, x: 320 }, { text: B, x: 940, blur: 9 }]); return ["review", () => p]; },
  // The code is readable in ONE frame of a 4-second clip.
  "one frame only": async (fps) => { const p = await picture([{ text: A }]); return [null, (n) => (n === fps * 2 ? p : blank), fps * 4]; },
};
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };
async function open(video) {
  const server = createServer((q, r) => { const f = join(LAB, q.url === "/" ? "index.html" : q.url.split("?")[0]); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "text/plain", "Cache-Control": "no-cache" }).end(readFileSync(f)); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const dir = mkdtempSync(join(work, "p-")), p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + dir, "--no-first-run", "--window-size=500,1200", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + video, "about:blank"], { stdio: "ignore" });
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(150); try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"), ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); };
  const cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (js) => { const r = await cmd("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const until = async (js, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(25)) if (await run(js)) return; throw Error("Timed out: " + js); };
  await cmd("Page.enable");
  // Notes the printed number in every picture the lab hands to its reader.
  // Untilted full frames only: turned copies are re-reads of the same frame.
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: `${OLD ? "delete window.VideoFrame;" : ""}window.$=(i)=>document.getElementById(i);window.used=[];{const g=CanvasRenderingContext2D.prototype.getImageData;CanvasRenderingContext2D.prototype.getImageData=function(...a){const r=g.apply(this,a);if(this.getTransform().isIdentity){let n=0;for(let k=0;k<12;k++)if(r.data[(680*r.width+130+k*60)*4]<120)n|=1<<k;used.push(n-1)}return r}}` });
  await cmd("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  await until(`!!window.$ && !!$("open") && !$("open").disabled`);
  if (MODE) await run(`$("mode").value=${JSON.stringify(MODE)}`);
  const camera = async () => { await run(`$("open").click()`); await until(`!$("go").disabled`); await sleep(300); };
  await camera();
  const scan = async () => {
    const n = await run(`$("count").textContent`);
    await run(`used.length=0;$("go").click()`);
    await until(`$("count").textContent!==${JSON.stringify(n)}`);
    return run(`(()=>{const s=$("status").textContent.split(" · "),ms=/(\\d+) ms/.exec($("status").textContent);return{code:/^No accepted/.test(s[0])?null:s[0],ms:ms?+ms[1]:null,used:[...used]}})()`);
  };
  return { run, until, scan, camera, cmd, close: async () => { await Promise.race([cmd("Browser.close"), sleep(1500)]); p.kill(); server.closeAllConnections(); server.close(); } };
}
/**
 * The same frame used twice in a row. One exception: when its clip starts over,
 * Chrome's fake camera captures picture 0 twice, 30 to 78 ms apart and with
 * different timestamps (measured on the camera track itself, without the lab).
 */
const repeats = (used) => used.filter((n, i) => i && n === used[i - 1] && !(n === 0 && used[i - 2] !== 0)).length;
async function withScene(name, fps, work_) {
  const [allowed, at, count = fps * 2] = await SCENES[name](fps), file = join(work, `${name.replace(/\W+/g, "-")}-${fps}.y4m`);
  await clip(file, fps, count, at);
  const b = await open(file);
  try { return await work_(b, allowed); } finally { await b.close(); }
}
let failed = 0;
const say = (ok, text, detail) => { if (!ok) failed++; console.log((ok ? "PASS " : "FAIL ") + text + (detail === undefined ? "" : "  " + JSON.stringify(detail))); };

if (COMPARE) {
  const rows = [], tries = +option("tries", 10);
  const jobs = option("scenes", Object.keys(SCENES).join()).split(",").flatMap((s) => option("fps", "15,30").split(",").map((f) => [s, +f]));
  const next = async () => {
    for (let j; (j = jobs.shift()); )
      await withScene(j[0], j[1], async (b, allowed) => {
        for (const slow of [1, 4]) {
          await b.cmd("Emulation.setCPUThrottlingRate", { rate: slow });
          await b.scan(); // warm-up, not counted
          for (let i = 0; i < tries; i++) { const r = await b.scan(); rows.push({ scene: j[0], fps: j[1], slow, allowed, ...r }); await sleep(37 * (i % 5)); }
        }
      });
  };
  await Promise.all(Array.from({ length: +option("browsers", 4) }, next));
  mkdirSync(join(COMPARE, ".."), { recursive: true });
  writeFileSync(COMPARE, JSON.stringify(rows));
  console.log(rows.length + " attempts");
} else {
  await Promise.all([15, 30].map(async (fps) => {
    await withScene("one frame only", fps, async (b) => {
      const all = [];
      for (let i = 0; i < 8; i++) all.push(await b.scan());
      const wrong = all.filter((r) => r.code), shown = all.filter((r) => r.used.includes(fps * 2)).length;
      say(shown > 0 && !wrong.length, `${fps} fps: a code seen in one single frame is never accepted`, { attempts: all.length, thatContainedTheFrame: shown, accepted: wrong.length, lastFramesUsed: wrong[0]?.used.slice(-4) });
    });
    await withScene("steady", fps, async (b) => {
      const all = [];
      for (let i = 0; i < 8; i++) all.push(await b.scan());
      say(all.every((r) => r.code === A), `${fps} fps: a packet that does not move is still read`, all.map((r) => r.ms));
      say(all.every((r) => repeats(r.used) === 0 && r.used.length >= 2), `${fps} fps: every accepted read used separate camera frames`, all.map((r) => r.used.join("+")));
      // Stop at different moments, then start again: nothing late may appear,
      // neither as an attempt nor, with product lookup on, as a product.
      let stopped = 0, late = 0;
      await b.run(`$("lookup").click()`);
      await b.until(`!$("product").hidden && !/loading/.test($("p-list").textContent)`);
      for (const wait of [0, 0, 5, 10, 20, 30, 40, 50]) {
        const trials = await b.run(`$("count").textContent`);
        await b.run(`$("go").click()`);
        await sleep(wait);
        // Stops only when the scan has not finished by itself.
        if (await b.run(`(()=>{const open=$("count").textContent===${JSON.stringify(trials)};$("stop").click();return open})()`)) {
          stopped++;
          await sleep(300);
          if (await b.run(`$("count").textContent!==${JSON.stringify(trials)}||!!$("p-result")`)) late++;
        }
        await b.camera();
      }
      say(stopped > 0 && !late, `${fps} fps: stopped scans record nothing later`, { stopped, late });
      if (await b.run(`$("go").disabled`)) await b.camera();
      say((await b.scan()).code === A, `${fps} fps: the camera restarts and reads again`);
      await b.until(`!!$("p-result")`);
      say(await b.run(`$("p-card").textContent.includes("${A}")`), `${fps} fps: product lookup gets the new read`);
    });
    if (fps === 30 && readFileSync(join(LAB, "index.html"), "utf8").includes('id="mode"'))
      await withScene("blank", fps, async (b) => {
        const count = () => b.run(`$("count").textContent`), text = () => b.run(`$("status").textContent`);
        // Two taps at once are one attempt.
        await b.run(`$("go").click();$("go").click()`);
        await b.until(`!$("go").disabled`);
        say((await count()) === "1 attempts", "double tap on Start: one attempt");
        // Going to the background in the middle stops the camera: not a miss, no late result.
        await b.run(`$("go").click()`);
        await sleep(200);
        await b.run(`Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))`);
        await sleep(2300);
        say((await count()) === "1 attempts" && /Camera stopped/.test(await text()), "in the background: camera stopped, nothing recorded", await text());
        await b.run(`delete document.hidden`);
        await b.camera();
        say((await b.scan()).code === null, "after coming back: scanning works again");
        // The camera permission is refused, then given.
        await b.run(`$("stop").click();window.real=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("x","NotAllowedError")};$("open").click()`);
        await b.until(`!$("open").disabled`);
        say(/NotAllowedError/.test(await text()), "camera refused: a clear message, and it can be tried again", await text());
        await b.run(`navigator.mediaDevices.getUserMedia=window.real`);
        await b.camera();
        say((await b.scan()).code === null, "camera allowed again: scanning works");
        const [light, zoom] = await b.run(`[$("light").disabled,$("zoom").disabled]`);
        say(light && zoom, "light and zoom stay off where the camera has none");
      });
    await withScene("two packets", fps, async (b) => { const all = [await b.scan(), await b.scan(), await b.scan()]; say(all.every((r) => !r.code), `${fps} fps: two packets, nothing chosen`); });
  }));
  console.log(failed ? failed + " FAILED" : "ALL PASS");
}
await sleep(400);
try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
process.exit(failed ? 1 : 0);
