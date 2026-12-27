// Drives the built V5.7 page in real, hidden Chrome with its own empty profile
// and a printed label made on the spot. NOT a phone test and not a real pack.
//   node tools/build-label-reader.mjs && node tools/check-label-reader.mjs
//   --photos list.json   private photos instead: [{ file, frame: [x0,y0,x1,y1] in parts of 1 }], prints what is read
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const CHROME = process.env.CHROME ?? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
const work = mkdtempSync(join(tmpdir(), "tarazu-v57-")), downloads = join(work, "dl"), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), slow = +(process.env.SLOW ?? 1);
mkdirSync(downloads);
let failed = 0;
const check = (name, good, detail) => { if (!good) failed++; console.log((good ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : "  " + JSON.stringify(detail))); };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".onnx": "application/octet-stream" };
let online = true, modelRequests = 0;
const server = createServer((q, r) => {
  const f = join(".labs/label-reader", q.url === "/" ? "index.html" : q.url.split("?")[0].slice(1));
  // The first try to save the reader for offline use is cut off half way.
  if (q.url === "/read.onnx" && ++modelRequests === 2) return void (r.writeHead(200, { "Content-Length": 21234383 }), r.write(Buffer.alloc(1000)), setTimeout(() => r.destroy(), 200));
  if (!online || !existsSync(f)) return r.writeHead(online ? 404 : 503).end();
  r.writeHead(200, { "Content-Type": TYPES[extname(f)], "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" }).end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + join(work, "profile"), "--no-first-run", "--disable-background-networking", "--disable-component-update", "about:blank"], { stdio: "ignore" });
let port;
for (let i = 0; i < 80 && !port; i++) { await sleep(150); try { port = readFileSync(join(work, "profile/DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map(), errors = [], urls = new Set();
ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) return waiting.get(m.id)?.(m); if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description); if (m.method === "Network.requestWillBeSent") urls.add(m.params.request.url); if (m.method === "Page.javascriptDialogOpening") cmd("Page.handleJavaScriptDialog", { accept: true }); };
const cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (js) => { const r = await cmd("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw Error(js + " " + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
const until = async (js, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(40)) if (await run(js)) return; throw Error("Timed out: " + js + " · " + (await run(`document.getElementById("status").textContent+" · "+document.getElementById("offline").textContent`))); };
const picture = async (name) => { if (process.env.PICTURES) writeFileSync(join(process.env.PICTURES, name + ".png"), Buffer.from((await cmd("Page.captureScreenshot", { captureBeyondViewport: true, format: "png" })).result.data, "base64")); };
/** Puts a photo in, pulls a frame with a finger-like pointer and reads it. */
async function read(file, [x0, y0, x1, y1]) {
  const node = (await cmd("DOM.querySelector", { nodeId: (await cmd("DOM.getDocument")).result.root.nodeId, selector: "#camera" })).result.nodeId;
  await cmd("DOM.setFileInputFiles", { files: [file.replaceAll("/", process.platform === "win32" ? "\\" : "/")], nodeId: node });
  await until(`/draw a frame/.test(document.getElementById("status").textContent)`);
  await run(`(()=>{const c=document.getElementById("photo"),r=c.getBoundingClientRect(),e=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:1,clientX:r.left+x*r.width,clientY:r.top+y*r.height,bubbles:true}));c.setPointerCapture=()=>{};e("pointerdown",${x0},${y0});e("pointermove",${x1},${y1});e("pointerup",${x1},${y1})})()`);
  await until(`!document.getElementById("read").disabled`);
  const before = await run(`document.getElementById("status").textContent`);
  await run(`document.getElementById("read").click()`);
  await until(`!!document.getElementById("record")||/failed/.test(document.getElementById("status").textContent)`, 90000);
  return run(`({before:${JSON.stringify(before)},status:document.getElementById("status").textContent,fields:Object.fromEntries([...document.querySelectorAll(".field")].map(f=>[f.id.slice(2),[f.querySelector(".value").textContent,...[...f.querySelectorAll("small")].map(s=>s.textContent)]])),loose:document.querySelector("#result .note")?.textContent??null,text:document.querySelector("#result pre").textContent})`);
}
const mark = (marks) => run(`${JSON.stringify(Object.entries(marks))}.forEach(([f,m])=>document.querySelector("#f-"+f+" [data-mark="+m+"]").click());document.getElementById("record").click()`);
try {
  for (const m of ["Runtime.enable", "Page.enable", "Network.enable", "DOM.enable"]) await cmd(m);
  await cmd("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await cmd("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  if (slow > 1) await cmd("Emulation.setCPUThrottlingRate", { rate: slow });
  const url = `http://127.0.0.1:${server.address().port}/`;
  await cmd("Page.navigate", { url });
  await until(`/Reader ready/.test(document.getElementById("status")?.textContent??"")`);
  const list = process.argv.indexOf("--photos");
  if (list > 0) {
    for (const p of JSON.parse(readFileSync(process.argv[list + 1], "utf8"))) { const r = await read(p.file, p.frame); console.log("== " + p.file + "\n" + JSON.stringify(r.fields, null, 1) + "\n" + (r.loose ?? "") + "\n" + r.status + "\n" + r.text); await picture("photo-" + id); await run(`for(const b of document.querySelectorAll(".marks button:first-child"))b.click();document.getElementById("record").click()`); }
  } else {
    const label = Buffer.from(await run(`(async()=>{const c=new OffscreenCanvas(1500,1000),g=c.getContext("2d");g.fillStyle="#e8e6e2";g.fillRect(0,0,1500,1000);g.fillStyle="#111";g.font="600 54px sans-serif";["NS/BN/","₹ PER g:","","MFD.","/USE BY:","","NET WT.:"].forEach((t,i)=>g.fillText(t,220,260+i*62));g.fillStyle="#bdbbb8";g.font="54px monospace";g.fillText("3.1/A7431B9^^/0.45",640,300);g.fillText("10NOV26/09MAR27",640,400);g.fillText("48 g",640,500);const b=new Uint8Array(await (await c.convertToBlob({type:"image/png"})).arrayBuffer());let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s)})()`), "base64"), file = join(work, "label.png"), part = [0.1, 0.15, 0.93, 0.72];
    writeFileSync(file, label);
    const r = await read(file, part), v = (f) => r.fields[f][0];
    check("pale made-up label: batch, both dates, no best before, no MRP", v("batch") === "A7431B9^^" && v("made") === "10 Nov 2026" && v("expiry") === "09 Mar 2027" && v("bestBefore") === "Not read" && v("mrp") === "Not read", r);
    check("a large frame is pointed out", /frame is large/.test(r.before), r.before);
    await picture("generated");
    check("recording waits until every field is marked", await run(`document.getElementById("record").disabled`));
    check("a field that was read cannot be marked unread, one that was not read cannot be marked correct", await run(`!document.querySelector("#f-made [data-mark=unread]")&&!document.querySelector("#f-mrp [data-mark=correct]")`));
    await mark({ mrp: "notPrinted", made: "correct", bestBefore: "notPrinted", expiry: "wrong", batch: "correct" });
    check("one attempt is counted", (await run(`document.getElementById("count").textContent`)) === "1 attempt");
    await run(`document.getElementById("save").click()`);
    for (let i = 0; i < 50 && !readdirSync(downloads).some((f) => f.endsWith(".json")); i++) await sleep(100);
    const text = readFileSync(join(downloads, readdirSync(downloads).find((f) => f.endsWith(".json"))), "utf8"), saved = JSON.parse(text);
    check("results file: marks, no picture", saved.attempts.length === 1 && saved.attempts[0].marks.expiry === "wrong" && saved.attempts[0].suggestions.saved === false && !/base64|data:image/.test(text) && text.length < 20000, text.length);
    check("nothing is stored except the lab's own files", (await run(`(async()=>JSON.stringify([localStorage.length,(await indexedDB.databases()).length,document.cookie]))()`)) === '[0,0,""]');
    await until(`/^Works without internet/.test(document.getElementById("offline").textContent)`);
    check("offline saving goes on after it was cut off", modelRequests === 3, modelRequests);
    for (const turns of [0, 1, 2, 3]) {
      writeFileSync(file, Buffer.from(await run(`(async()=>{const W=1500,H=1000,q=${turns},c=new OffscreenCanvas(q%2?H:W,q%2?W:H),g=c.getContext("2d");g.fillStyle="#dcdcda";g.fillRect(0,0,c.width,c.height);g.translate(c.width/2,c.height/2);g.rotate(q*Math.PI/2);g.translate(-W/2,-H/2);g.fillStyle="#222";g.font="54px sans-serif";["MFG. DATE  :","USE BY","BATCH NO.  :","MRP. ₹(INCL. OF","ALL TAXES);USP:"].forEach((t,i)=>g.fillText(t,150,260+i*120));g.font="600 50px sans-serif";["12/11/26","25/05/27","XKTM24A","Rs. 85.00","Rs.0.41 Per g"].forEach((t,i)=>g.fillText(t,850,240+i*62));g.translate(1125,370);g.rotate(-Math.PI/2);g.font="600 40px sans-serif";g.fillText("20 07:40",0,0);const b=new Uint8Array(await (await c.convertToBlob({type:"image/png"})).arrayBuffer());let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s)})()`), "base64"));
      const frame = [[0.07, 0.12, 0.93, 0.85], [0.15, 0.07, 0.88, 0.93], [0.07, 0.15, 0.93, 0.88], [0.12, 0.07, 0.85, 0.93]][turns], a = await read(file, frame), f = a.fields;
      // 12/11/26 can also be 11 December, so both are shown.
      check(`columns at different heights, photo turned by ${turns * 90}°`, f.batch[0] === "XKTM24A" && f.mrp[0] === "₹85.00" && f.expiry[0] === "25 May 2027" && f.made.join().includes("12 Nov 2026") && f.bestBefore[0] === "Not read", { status: a.status, batch: f.batch, made: f.made, expiry: f.expiry, mrp: f.mrp[0], text: a.text });
      await picture("turned-" + turns);
      await run(`for(const b of document.querySelectorAll(".marks button:first-child"))b.click();document.getElementById("record").click()`);
    }
    // A can: dates name themselves, price and code have no heading.
    writeFileSync(file, Buffer.from(await run(`(async()=>{const c=new OffscreenCanvas(1500,900),g=c.getContext("2d");g.fillStyle="#dcdcda";g.fillRect(0,0,1500,900);g.fillStyle="#222";g.font="600 64px sans-serif";g.fillText("PR14MAY26/21:07/95.00",250,400);g.fillText("EX14MAY28/7316",250,500);const b=new Uint8Array(await (await c.convertToBlob({type:"image/png"})).arrayBuffer());let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s)})()`), "base64"));
    const can = await read(file, [0.1, 0.3, 0.9, 0.65]), items = await run(`[...document.querySelectorAll("#unnamed .item")].map(i=>[i.querySelector(".value").textContent,...[...i.querySelectorAll("button")].map(b=>b.dataset.for)].join())`);
    check("values without a heading are listed, not put in a field", can.fields.made[0] === "14 May 2026" && can.fields.expiry[0] === "14 May 2028" && can.fields.mrp[0] === "Not read" && can.fields.batch[0] === "Not read" && items.join(" ") === "95.00,mrp 7316,batch,mrp", [items, can.fields, can.text]);
    const tap = (i, f) => run(`document.querySelectorAll("#unnamed .item")[${i}].querySelector("[data-for=${f}]").click()`), state = () => run(`["mrp","batch"].map(f=>{const b=document.querySelector("#f-"+f),p=b.querySelector(".pick");return (p.hidden?"-":p.querySelector("input").value)+" "+(b.querySelector("[aria-pressed=true]")?.dataset.mark??"-")}).join()`);
    await tap(1, "mrp");
    const wrongWay = await state();
    await tap(1, "batch");
    const moved = await state();
    await tap(0, "mrp");
    const both = await state();
    await tap(0, "mrp");
    const undone = await state();
    await tap(0, "mrp");
    check("a value is chosen, moved and undone by a person only", wrongWay === "7316.00 unread,- -" && moved === "- unread,7316 unread" && both === "95.00 unread,7316 unread" && undone === "- unread,7316 unread", [wrongWay, moved, both, undone]);
    await picture("chosen");
    await run(`(()=>{const i=document.querySelector("#f-batch .pick input");i.value="L7316";i.dispatchEvent(new Event("input"))})()`);
    await mark({ made: "correct", expiry: "correct", bestBefore: "notPrinted" });
    check("chosen values are counted apart from read ones", /2 correct, 0 wrong, 2 unread, 1 not printed\. 2 of the unread chosen by you/.test(await run(`document.getElementById("status").textContent`)));
    for (const f of readdirSync(downloads)) rmSync(join(downloads, f));
    await run(`document.getElementById("save").click()`);
    for (let i = 0; i < 50 && !readdirSync(downloads).some((f) => f.endsWith(".json")); i++) await sleep(100);
    const last = JSON.parse(readFileSync(join(downloads, readdirSync(downloads).find((f) => f.endsWith(".json"))), "utf8")).attempts.at(-1);
    check("the file keeps what was found and what the person made of it", last.chosen.batch.found === "7316" && last.chosen.batch.final === "L7316" && last.chosen.mrp.final === "95.00" && last.marks.batch === "unread" && !last.suggestions.fields.batch.length, last.chosen);
    writeFileSync(file, label);
    online = false;
    await cmd("Page.navigate", { url: url });
    await sleep(500);
    await until(`/Reader ready/.test(document.getElementById("status")?.textContent??"")`);
    const again = await read(file, part);
    check("without the server it loads and reads the same", again.fields.made[0] === "10 Nov 2026" && again.fields.batch[0] === "A7431B9^^", again.status);
    check("no request leaves the lab", [...urls].every((u) => u.startsWith(url) || /^(blob|data):/.test(u)), [...urls].filter((u) => !u.startsWith(url)));
  }
  check("no page errors", !errors.length, errors);
  console.log("threads and load:", await run(`crossOriginIsolated`));
} catch (e) { check("ran to the end", false, e.message); }
await Promise.race([cmd("Browser.close"), sleep(2000)]);
chrome.kill(); server.close(); server.closeAllConnections?.();
await sleep(500);
try { rmSync(work, { recursive: true, force: true }); } catch {}
console.log(failed ? failed + " FAILED" : "ALL PASS");
process.exit(failed ? 1 : 0);
