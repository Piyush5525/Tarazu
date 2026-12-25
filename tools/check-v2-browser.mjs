// Drives the built lab in real, hidden Chrome with made-up barcode videos.
// Not a phone test. Run after `npm test`: npm run check:browser
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeBarcode, prepareZXingModule } from "zxing-wasm/writer";

const CHROME = process.env.CHROME ?? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!CHROME) throw Error("Chrome not found. Set CHROME to its path.");
const work = mkdtempSync(join(tmpdir(), "tarazu-v2-"));
const require = createRequire(import.meta.url);
await prepareZXingModule({ overrides: { wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")) }, fireImmediately: true });
const W = 1280, H = 720, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A short clip with barcodes at given x positions and a moving square. */
async function clip(name, codes) {
  const frame = Buffer.alloc(W * H, 235);
  for (const [text, format, left] of codes) {
    const { symbol } = await writeBarcode(text, { format });
    const row = symbol.data.subarray(0, symbol.width);
    for (let y = 220; y < 480; y++) for (let x = 0; x < symbol.width * 4; x++) if (row[x >> 2] < 128) frame[y * W + left + x] = 16;
  }
  const grey = Buffer.alloc((W * H) / 2, 128), out = [Buffer.from(`YUV4MPEG2 W${W} H${H} F15:1 Ip A1:1 C420\n`)];
  for (let f = 0; f < 15; f++) {
    const y = Buffer.from(frame);
    for (let r = 20; r < 70; r++) y.fill(16, r * W + 20 + f * 20, r * W + 70 + f * 20);
    out.push(Buffer.from("FRAME\n"), y, grey);
  }
  writeFileSync(join(work, name), Buffer.concat(out));
}
await clip("tedhe.y4m", [["8909081007224", "EAN13", 420]]);
await clip("redbull.y4m", [["90162602", "EAN8", 420]]);
await clip("two.y4m", [["8909081007224", "EAN13", 120], ["90162602", "EAN8", 800]]);

function serve() {
  const types = { html: "text/html", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", txt: "text/plain" };
  const s = createServer((q, r) => {
    const f = join(".lab", q.url === "/" ? "index.html" : q.url.split("?")[0]);
    if (!existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "Content-Type": types[f.split(".").at(-1)] ?? "", "Cache-Control": "no-cache" }).end(readFileSync(f));
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}
let failed = 0;
const lines = [];
const check = (name, good, detail) => {
  if (!good) failed++;
  lines.push((good ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : "  " + JSON.stringify(detail)));
};
async function chrome(video) {
  const dir = mkdtempSync(join(work, "profile-")), downloads = join(dir, "dl");
  mkdirSync(downloads);
  const p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + dir, "--no-first-run", "--window-size=390,844", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + join(work, video), "about:blank"], { stdio: "ignore" });
  let port;
  for (let i = 0; i < 80 && !port; i++) { await sleep(150); try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map(), b = { errors: [], urls: new Set(), downloads };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) return waiting.get(m.id)?.(m);
    if (m.method === "Runtime.exceptionThrown") b.errors.push(m.params.exceptionDetails.exception?.description);
    if (m.method === "Network.requestWillBeSent") b.urls.add(m.params.request.url);
    if (m.method === "Page.javascriptDialogOpening") b.cmd("Page.handleJavaScriptDialog", { accept: true });
  };
  b.cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  b.run = async (js) => {
    const r = await b.cmd("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw Error(js + " " + r.result.exceptionDetails.exception?.description);
    return r.result.result.value;
  };
  b.until = async (js, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(40)) if (await b.run(js)) return true; throw Error("Timed out: " + js); };
  for (const m of ["Runtime.enable", "Page.enable", "Network.enable"]) await b.cmd(m);
  await b.cmd("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await b.cmd("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await b.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.$=(i)=>document.getElementById(i);window.photos=0;{const t=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(...a){photos++;return t.apply(this,a)}}` });
  b.load = async (url) => { await b.cmd("Page.navigate", { url }); await b.until(`!!window.$ && !!$("open") && !$("open").disabled && $("cache").textContent==="Local cache ready"`); };
  b.camera = async () => { await b.run(`$("open").click()`); await b.until(`!$("go").disabled`); };
  b.lookup = async () => { await b.run(`$("lookup").click()`); await b.until(`!$("product").hidden && !/loading/.test($("p-list").textContent)`); };
  b.scan = async (typed = "") => {
    const n = await b.run(`$("count").textContent`);
    await b.run(`$("expected").value=${JSON.stringify(typed)};$("go").click()`);
    await b.until(`$("count").textContent!==${JSON.stringify(n)} && !$("go").disabled`);
    await b.until(`!!$("p-result") || $("p-note").textContent!=="Reading…"`);
    return b.run(`$("p-result")?.dataset.status ?? $("p-note").textContent`);
  };
  b.tap = (text) => b.run(`(()=>{const x=[...document.querySelectorAll("#product button")].filter(e=>e.textContent===${JSON.stringify(text)}).at(-1);if(!x)throw Error("no button "+${JSON.stringify(text)});x.click()})()`);
  b.note = () => b.run(`$("p-note").textContent`);
  b.noteIs = (re) => b.until(`${re}.test($("p-note").textContent)`);
  b.pick = async (item, first = "Choose the item") => { await b.tap(first); await b.until(`!!$("p-item")`); await b.run(`$("p-item").value=${JSON.stringify(item)};$("p-item").onchange()`); };
  b.save = async (tick) => { await b.tap("Save this link for next time…"); await b.until(`!!$("p-confirm")`); if (tick) await b.run(`document.querySelectorAll("#p-link input[type=checkbox]").forEach(x=>x.checked=true)`); await b.tap("Save link permanently"); };
  b.close = async () => { await Promise.race([b.cmd("Browser.close"), sleep(2000)]); p.kill(); };
  return b;
}
const text = `$("p-card").textContent`;
/** Everything stored on the page's origin, to prove that nothing was written. */
const stored = `(async()=>{const out=[];for(const {name} of await indexedDB.databases()){const db=await new Promise(r=>{const q=indexedDB.open(name);q.onsuccess=()=>r(q.result)});for(const s of db.objectStoreNames)out.push([name,s,await new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)})]);db.close()}return JSON.stringify([out,{...localStorage},{...sessionStorage}])})()`;

async function tedhe() {
  const server = await serve(), url = `http://127.0.0.1:${server.address().port}/`, b = await chrome("tedhe.y4m");
  await b.load(url);
  await b.camera();
  await b.run(`$("expected").value="8909081007224";$("go").click()`);
  await b.until(`$("count").textContent==="1 attempts"`);
  check("V1 mode: match, and V2 not loaded", (await b.run(`/match/.test($("status").textContent) && $("product").hidden`)) && ![...b.urls].some((u) => /product|catalogue/.test(u)));
  await b.lookup();
  check("public list loads after the camera", /22008 products/.test(await b.run(`$("p-list").textContent`)));
  // The answer key says Red Bull; the packet says otherwise. The packet wins.
  check("unknown packet; typed answer key ignored", (await b.scan("90162602")) === "UNKNOWN" && (await b.run(`$("p-digits").textContent`)) === "8909081007224" && /wrong-digits/.test(await b.run(`$("status").textContent`)));
  await b.pick("p-red-bull");
  await b.tap("Use for this scan only");
  await b.noteIs(/No link was saved/);
  check("using a wrong item once saves no link", (await b.scan()) === "UNKNOWN");
  await b.pick("p-red-bull");
  await b.save(false);
  await b.noteIs(/Tick every check/);
  check("a wrong link is stopped until its warning is ticked", /nothing can check your choice/.test(await b.run(text)));
  await b.tap("Do not save");
  check("still unknown after refusing", (await b.scan()) === "UNKNOWN");
  await b.pick("p-red-bull");
  await b.save(true);
  await b.noteIs(/Link saved/);
  check("incident reproduced: a ticked wrong link opens Red Bull", (await b.scan()) === "LINKED" && /Red Bull/.test(await b.run(text)));
  await b.tap("Wrong item?");
  await b.noteIs(/Link taken off/);
  check("Wrong item? removes it", (await b.run(`$("p-result").dataset.status`)) === "UNKNOWN");
  await b.pick("p-tedhe-medhe");
  await b.save(true);
  await b.noteIs(/Link saved/);
  const before = await b.run(stored);
  check("corrected link", (await b.scan()) === "LINKED" && /Tedhe Medhe/.test(await b.run(text)));
  await b.tap("Yes, use for this scan");
  await b.noteIs(/for this scan only/);
  check("scanning and using one shown product write nothing", /Tedhe Medhe/.test(before) && (await b.run(stored)) === before);
  await b.run(`$("p-shop").value="practice-shop-B";$("p-shop").onchange()`);
  check("other shop does not see it", (await b.scan()) === "UNKNOWN");
  await b.run(`$("p-shop").value="practice-shop-A";$("p-shop").onchange()`);
  await b.scan();
  await b.tap("Pretend another phone linked this barcode to a different item");
  await b.noteIs(/other phone linked/);
  check("two phones disagree: conflict, nothing chosen", (await b.scan()) === "CONFLICT" && !(await b.run(`[...document.querySelectorAll("#product button")].some(x=>/^Yes/.test(x.textContent))`)));
  await b.pick("p-tedhe-medhe");
  await b.save(true);
  await b.noteIs(/Link saved/);
  check("conflict settled by a person", (await b.scan()) === "LINKED");
  check("fits a 360 px phone", await b.run(`document.documentElement.scrollWidth<=360`));
  await b.run(`$("p-save").click()`);
  let file;
  for (let i = 0; i < 50 && !file; i++) { await sleep(100); file = readdirSync(b.downloads).find((f) => f === "tarazu-attempts-v2.json"); }
  const out = JSON.parse(readFileSync(join(b.downloads, file), "utf8"));
  check("V2 results file: contract valid, no item names", out.attempts.every((a) => a.contractProblems?.length === 0) && !/Tedhe|Red Bull|practice-shop/.test(JSON.stringify(out)), { attempts: out.attempts.length, lookupMs: Math.max(...out.attempts.map((a) => a.lookupMs)) });
  check("no photo was taken", (await b.run("photos")) === 0);
  await b.run(`$("stop").click()`);
  check("stopping the camera clears the result", (await b.run(`!$("p-result")`)) === true);
  // Really offline: the server is gone.
  server.closeAllConnections();
  server.close();
  const t = Date.now();
  await b.load(url);
  await b.camera();
  await b.lookup();
  const restartMs = Date.now() - t;
  check("offline restart: list and saved link still there", (await b.scan()) === "LINKED" && /22008/.test(await b.run(`$("p-list").textContent`)), { restartMs });
  check("only this computer was contacted", [...b.urls].every((u) => u.startsWith(url) || u.startsWith("blob:")));
  check("no script errors", !b.errors.length, b.errors);
  await b.close();
}
async function others() {
  const server = await serve(), url = `http://127.0.0.1:${server.address().port}/`;
  await Promise.all([["redbull.y4m", "SUGGESTED"], ["two.y4m", "AMBIGUOUS"]].map(async ([video, want]) => {
    const b = await chrome(video);
    await b.load(url);
    await b.camera();
    await b.lookup();
    const got = await b.scan();
    check(video + " gives " + want, got === want, got);
    if (want === "SUGGESTED") check("suggestion has no use button", !(await b.run(`[...document.querySelectorAll("#product button")].some(x=>/^Yes/.test(x.textContent))`)) && /Red Bull Energy Drink/.test(await b.run(text)));
    else check("two packets: no choice offered", (await b.run(`document.querySelectorAll("#p-card button").length`)) === 0);
    check(video + " no script errors", !b.errors.length, b.errors);
    await b.close();
  }));
  server.close();
}
async function storage() {
  const server = await serve(), b = await chrome("tedhe.y4m");
  await b.load(`http://127.0.0.1:${server.address().port}/`);
  const r = await b.run(`(async()=>{
    const m=await import("./product.js"), out={};
    const s=new m.IdbStore("check"), key="gtin:08909081007224";
    const e=(eventId,productId,parents=[])=>({eventId,shopId:"s",key,type:"LINK",parents,productId,variantId:null,product:{name:productId},verificationStatus:"confirmed",createdAt:"x"});
    const code=(p)=>p.then(x=>x,x=>x.code);
    out.add=await code(s.append(e("1","a"),{expectHeads:[]}));
    out.again=await code(s.append(e("1","a"),{expectHeads:[]}));
    out.reused=await code(s.append(e("1","b")));
    out.changed=await code(s.append(e("2","b"),{expectHeads:[]}));
    // Two tabs save different links in the same moment: one wins, one is told.
    const t=new m.IdbStore("check");
    out.race=(await Promise.all([s.append(e("3","c",["1"]),{expectHeads:["1"]}),t.append(e("4","d",["1"]),{expectHeads:["1"]})].map(code))).sort();
    // An interrupted write leaves nothing behind.
    const before=(await s.eventsFor("s",key)).length, put=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(v){const q=put.call(this,v);this.transaction.abort();return q};
    out.interrupted=await code(s.append(e("5","z")));
    IDBObjectStore.prototype.add=put;
    out.kept=(await s.eventsFor("s",key)).length===before;
    out.otherShop=(await s.eventsFor("s2",key)).length;
    await s.close();await t.close();
    out.reopened=(await new m.IdbStore("check").eventsFor("s",key)).length===before;
    const open=indexedDB.open;IDBFactory.prototype.open=()=>{throw Error("full")};
    const broken=new m.IdbStore("check2");out.broken=await code(broken.eventsFor("s",key));
    IDBFactory.prototype.open=open;out.recovers=(await broken.eventsFor("s",key)).length;
    return out})()`);
  const want = { add: "add", again: "duplicate", reused: "EVENT_ID_REUSED", changed: "MAPPING_CHANGED", race: ["MAPPING_CHANGED", "add"], interrupted: "STORAGE_FAILED", kept: true, otherShop: 0, reopened: true, broken: "STORAGE_FAILED", recovers: 0 };
  for (const k of Object.keys(want)) check("IndexedDB " + k, JSON.stringify(r[k]) === JSON.stringify(want[k]), r[k]);
  await b.close();
  server.close();
}
async function bench() {
  const server = await serve(), b = await chrome("tedhe.y4m");
  await b.load(`http://127.0.0.1:${server.address().port}/`);
  const r = await b.run(`(async()=>{
    const m=await import("./product.js");
    const t0=performance.now(), body=await (await fetch("./catalogue.json")).text(), t1=performance.now();
    const cat=m.Catalogue.parse(body), t2=performance.now();
    const t=[];for(let i=0;i<20000;i++){const g="0890"+String(i*49999%10000000000).padStart(10,"0");const a=performance.now();cat.get(g);t.push(performance.now()-a)}
    const total=t.reduce((a,b)=>a+b)/t.length;
    const catalogue={state:"ready",get:(g)=>cat.get(g)};
    const u0=(await navigator.storage.estimate()).usage;
    // Space taken by 10,000 links and items.
    const f=new m.IdbStore("size"), shop=m.madeUpShop(10000);await f.fill(shop.events,shop.products);
    const storageMB=+(((await navigator.storage.estimate()).usage-u0)/1048576).toFixed(1);await f.destroy();
    const s=await m.speed({catalogue,sizes:[100,1000,10000,22008,50000],lookups:1000});
    return {catalogue:{bytes:body.length,fetchMs:Math.round(t1-t0),parseAndCheckMs:Math.round(t2-t1),meanLookupMicroseconds:+(total*1000).toFixed(2)},storageMBfor10000:storageMB,heapMB:+(performance.memory.usedJSHeapSize/1048576).toFixed(1),links:s.sizes}})()`);
  lines.push("BENCH (this computer, not a phone) " + JSON.stringify(r, null, 1));
  for (const s of r.links) check(s.products + " links: median < 20 ms, p95 < 50 ms", s.medianMs < 20 && s.p95Ms < 50, s);
  await b.close();
  server.close();
}
const parts = { tedhe, others, storage, bench };
// Speed is measured alone afterwards, so the other browsers do not slow it.
const guard = (name) => parts[name]().catch((e) => check(name + " ran to the end", false, e.message));
const only = process.argv[2];
if (only) await guard(only);
else {
  await Promise.all(["tedhe", "others", "storage"].map(guard));
  await guard("bench");
}
console.log(lines.join("\n"));
console.log(failed ? failed + " FAILED" : "ALL PASS");
await sleep(500);
try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
process.exit(failed ? 1 : 0);
