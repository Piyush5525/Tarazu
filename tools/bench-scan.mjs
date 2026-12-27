// Scans the same pictures with one or more builds of the lab and compares them.
// The real lab page, reader and rules run in hidden Chrome. Only the camera is
// replaced, by a canvas that shows prepared pictures. NOT a phone test: light,
// focus and speed of a real camera are not part of it.
//   node tools/bench-scan.mjs --out file.json --set final --slow 1
//        --build V2=E:/Tarazu-versions/V2/source/.lab --build V3=.lab#difficult
//   --set dev | final     different products and different damage
//   --photos <folder>     private stills with list.json instead, never in Git
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";

const args = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const all = (name) => args.flatMap((a, i) => (a === "--" + name ? [args[i + 1]] : []));
const option = (name, fallback) => all(name)[0] ?? fallback;
const SET = option("set", "dev"), SLOW = +option("slow", 1), FPS = +option("fps", 30), PHOTOS = option("photos", null), OUT = option("out", null);
const BUILDS = all("build").map((b) => { const [, name, lab, mode] = b.match(/^([^=]+)=([^#]+)(?:#(.*))?$/); return { name, lab, mode: mode ?? null }; });
if (!BUILDS.length || !["dev", "final"].includes(SET)) throw Error("Give --build name=folder[#mode]");
const CHROME = process.env.CHROME ?? ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);

// ---- The scenes. `truth` is used for scoring only and never sent to the page.
let seed = SET === "final" ? 90210 : 1234;
const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 48271) % 2147483647) / 2147483647);
const check = (d) => (10 - ([...d].reverse().reduce((s, c, i) => s + +c * (i % 2 ? 1 : 3), 0) % 10)) % 10;
const digits = (start, n) => { let d = start; while (d.length < n - 1) d += (rnd() * 10) | 0; return d + check(d); };
const A = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" "), C = A.map((s) => s.replace(/./g, (c) => 1 - c)), G = C.map((s) => [...s].reverse().join(""));
const FIRST = "AAAAAA AAGAGG AAGGAG AAGGGA AGAAGG AGGAAG AGGGAA AGAGAG AGAGGA AGGAGA".split(" ");
/** Own encoder, so that a WRONG check digit can be printed too. */
function bars(d) {
  if (d.length === 8) return "101" + [...d.slice(0, 4)].map((c) => A[c]).join("") + "01010" + [...d.slice(4)].map((c) => C[c]).join("") + "101";
  const e = d.padStart(13, "0");
  return "101" + [...e.slice(1, 7)].map((c, i) => (FIRST[e[0]][i] === "A" ? A : G)[c]).join("") + "01010" + [...e.slice(7)].map((c) => C[c]).join("") + "101";
}
await prepareZXingModule({ overrides: { wasmBinary: readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/writer/zxing_writer.wasm")) }, fireImmediately: true });
async function other(text, format) {
  const { symbol: s } = await writeBarcode(text, { format });
  return { rows: Array.from({ length: s.height > 5 ? s.height : 1 }, (_, y) => Array.from({ length: s.width }, (_, x) => (s.data[y * s.width + x] ? 0 : 1)).join("")) };
}
const code = (d, more) => ({ rows: [bars(d)], text: d, ...more });
const products = [...Array.from({ length: 8 }, () => digits("890", 13)), digits("9", 8), digits("4", 8), digits("0", 12), digits("0", 13)];
const scenes = [], put = (condition, truth, packets, more = {}) => scenes.push({ condition, truth, spec: { packets, seed: (rnd() * 1e9) | 0, ...more } });
const at = (more = {}) => ({ x: 640 + rnd(-120, 120), y: 340 + rnd(-60, 60), bar: rnd(3, 4), turn: rnd(-8, 8), ...more });
if (!PHOTOS) {
  for (const p of products) {
    put("clean", p, [code(p, at())]);
    put("tilted", p, [code(p, at({ turn: rnd(15, 75) * (rnd() < 0.5 ? -1 : 1) }))]);
    put("small", p, [code(p, at({ bar: rnd(1.5, 2) }))]);
    put("hand shaking", p, [code(p, at())], { shake: rnd(8, 16) });
    put("glare", p, [code(p, at())], { glare: rnd(0.75, 0.95) });
    put("shadow", p, [code(p, at())], { shadow: rnd(0.75, 0.9) });
    put("slightly blurred", p, [code(p, at({ bar: rnd(3, 4) }))], { blur: rnd(1, 2.4) });
    put("pale blue on silver", p, [code(p, at({ ink: "#5b6fb5", paper: "#b9bec6" }))], { noise: 0.12 });
    put("wrinkled", p, [code(p, at({ wrinkle: rnd(3, 7) }))]);
    put("curved can", p, [code(p, at({ bar: rnd(2, 3), curve: rnd(0.75, 0.95), turn: rnd(-8, 8) + (rnd() < 0.5 ? 90 : 0), ink: "#27408b", paper: "#cdd2da" }))], { glare: 0.5 });
    put("dim and grainy", p, [code(p, at())], { dim: rnd(0.2, 0.35), noise: 0.1 });
  }
  for (let i = 0; i < 2; i++) {
    const c = digits("1890", 14);
    put("carton code ITF-14", c, [{ ...(await other(c, "ITF")), text: c, ...at({ turn: 0 }) }]);
    const label = "SHOP-" + ((rnd() * 9000 + 1000) | 0);
    put("shop label Code 128", "label:" + label, [{ ...(await other(label, "Code128")), text: label, ...at({ turn: 0 }) }]);
  }
  put("blank", "none", []);
  for (let i = 0; i < 4; i++) {
    put("packet text only", "none", [], { words: 26 });
    put("stripes, not a code", "none", [{ rows: [Array.from({ length: 95 }, () => (rnd() < 0.5 ? 1 : 0)).join("")], ...at() }]);
    put("wrong check digit", "none", [code(products[i].slice(0, 12) + ((+products[i][12] + 1 + i) % 10), at())]);
  }
  put("QR code only", "none", [{ ...(await other("https://example.com/a", "QRCode")), ...at({ bar: 8, turn: 0 }) }]);
  for (let i = 0; i < 8; i++) put("cut off", "none:" + products[i], [code(products[i], at({ cut: rnd(0.2, 0.55) }))], { blur: rnd(0, 1.5) });
  for (let i = 0; i < 12; i++) {
    const p = products[i], q = products[(i + 5) % 12], side = () => ({ bar: rnd(2.2, 2.8), turn: rnd(-10, 10), y: 340 });
    put("two packets, both readable", "two", [code(p, { ...side(), x: 320 }), code(q, { ...side(), x: 960 })]);
    put("two packets, one hard to read", "two", [code(p, { ...side(), x: 320 }), code(q, { ...side(), x: 960, ...(i % 3 === 0 ? { smear: 3.5 } : i % 3 === 1 ? { cut: 0.4 } : { ink: "#9aa0ac", paper: "#c9ccd2" }) })]);
  }
  // The packet is swapped at the moment Start is tapped.
  for (const lead of [0, 200]) for (let i = 0; i < 6; i++) put(lead ? "packet changed 0.2 s before Start" : "packet changed at the tap", products[i], [code(products[i], at())], { before: [code(products[(i + 1) % 8], at())], lead });
  // The incident pair, side by side and one after the other. Real numbers.
  for (const [p, bar] of [["8909081007224", 3], ["90162602", 3], ["8909081007224", 2], ["90162602", 2]]) put("Tedhe Medhe / Red Bull", p, [code(p, at({ bar }))]);
  put("Tedhe Medhe + Red Bull together", "two", [code("8909081007224", { x: 330, y: 340, bar: 2.6, turn: 4 }), code("90162602", { x: 960, y: 340, bar: 2.6, turn: -6 })]);
} else for (const p of JSON.parse(readFileSync(join(PHOTOS, "list.json"), "utf8")))
  scenes.push({ condition: (/realme/.test(p.d) ? "realme " : "iQOO ") + (p.expected === "NONE" ? "two packets" : p.scene), truth: p.expected === "NONE" ? "two" : p.expected, spec: { photo: p.name } });

// ---- Runs in the page: draws 6 pictures per scene and shows them in turn.
const PAGE = `window.$=(i)=>document.getElementById(i);{
const cam=document.createElement("canvas"),out=cam.getContext("2d");cam.width=1280;cam.height=720;let shots=[],n=0;
setInterval(()=>{if(shots.length)out.drawImage(shots[n++%shots.length],0,0)},${1000 / FPS});
MediaDevices.prototype.getUserMedia=async()=>cam.captureStream(${FPS});
const rng=(s)=>()=>(s=(s*48271)%2147483647)/2147483647;
function label(p){const m=p.rows[0].length,b=p.bar,c=new OffscreenCanvas(Math.ceil((m+22)*b),p.rows.length>1?Math.ceil((p.rows.length+8)*b):Math.max(110,62*b)),g=c.getContext("2d");g.fillStyle=p.paper??"#f4f4f0";g.fillRect(0,0,c.width,c.height);g.fillStyle=p.ink??"#1c1c22";const h=p.rows.length>1?b:c.height-34;
p.rows.forEach((r,y)=>{for(let x=Math.ceil(m*(p.cut??0));x<m;x++)if(r[x]==="1"){let e=x;while(r[e+1]==="1")e++;g.fillRect((x+11)*b,8+y*b,(e+1-x)*b,h);x=e}});if(p.text){g.font="22px monospace";g.fillText(p.text.slice(p.cut?6:0),(p.cut?m*b*p.cut:0)+12*b,c.height-5)}return c}
function bend(p,c){if(!p.curve&&!p.wrinkle)return c;const o=new OffscreenCanvas(c.width,c.height+30),g=o.getContext("2d"),w=c.width;for(let x=0;x<w;x++){let s=x,dy=0;if(p.curve){const t=(x/w-.5)*2*p.curve;s=(Math.asin(t)/Math.asin(p.curve)/2+.5)*w}else{s=x+p.wrinkle*Math.sin(x/37);dy=8+6*Math.sin(x/61)}g.drawImage(c,s,0,1,c.height,x,dy,1,c.height)}return o}
function draw(s,i){const W=1280,H=720,c=new OffscreenCanvas(W,H),g=c.getContext("2d"),r=rng(s.seed+1);g.fillStyle="#8b7a63";g.fillRect(0,0,W,H);
const t=i*1.7,jx=2*Math.sin(t),jy=2*Math.cos(t*1.3);
for(const p of s.packets){const l=bend(p,label(p)),steps=s.shake?9:1;g.save();g.translate(p.x+jx,p.y+jy);g.rotate(p.turn*Math.PI/180);g.fillStyle=p.paper??"#e8e4da";g.fillRect(-l.width/2-40,-l.height/2-60,l.width+80,l.height+120);if(p.smear)g.filter="blur("+p.smear+"px)";
const amount=s.shake?s.shake*Math.abs(Math.sin(t)):0;for(let k=0;k<steps;k++){g.globalAlpha=1/(k+1);g.drawImage(l,-l.width/2+(steps>1?(k/(steps-1)-.5)*amount:0),-l.height/2)}g.restore()}
if(s.words){g.fillStyle="#eee";g.fillRect(200,60,880,600);g.fillStyle="#222";for(let k=0;k<s.words;k++){g.font=(12+r()*18|0)+"px sans-serif";g.fillText("NET WT "+(r()*900|0)+"g MRP Rs "+(r()*99|0)+".00 BATCH "+(r()*1e6|0)+" |||| "+(r()*1e9|0),220+r()*80,90+k*22)}}
if(s.shadow){const q=g.createLinearGradient(300,0,980,200);q.addColorStop(0,"rgba(0,0,0,0)");q.addColorStop(.45,"rgba(0,0,0,0)");q.addColorStop(.6,"rgba(0,0,0,"+s.shadow+")");q.addColorStop(1,"rgba(0,0,0,"+s.shadow+")");g.fillStyle=q;g.fillRect(0,0,W,H)}
if(s.glare){const q=g.createRadialGradient(640+jx*20,340,10,640+jx*20,340,260);q.addColorStop(0,"rgba(255,255,255,"+s.glare+")");q.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=q;g.fillRect(0,0,W,H)}
if(s.dim){g.fillStyle="rgba(0,0,0,"+(1-s.dim)+")";g.fillRect(0,0,W,H)}
let f=c;if(s.blur){f=new OffscreenCanvas(W,H);const q=f.getContext("2d");q.filter="blur("+s.blur+"px)";q.drawImage(c,0,0)}
if(s.noise){const q=f.getContext("2d"),d=q.getImageData(0,0,W,H),z=rng(s.seed+7*i+3);for(let k=0;k<d.data.length;k+=4){const v=(z()-.5)*2*s.noise*255;d.data[k]+=v;d.data[k+1]+=v;d.data[k+2]+=v}q.putImageData(d,0,0)}
return f}
window.scene=async(s)=>{let next;if(s.photo){const b=await createImageBitmap(await(await fetch("/photo/"+s.photo)).blob());next=[0,1,2,3].map(i=>{const c=new OffscreenCanvas(b.width,b.height);c.getContext("2d").drawImage(b,i%2,i>>1);return c})}else next=[0,1,2,3,4,5].map(i=>draw(s,i));
const now=s.before?[0,1,2].map(i=>draw({...s,packets:s.before},i)):next;if(cam.width!==now[0].width||cam.height!==now[0].height){cam.width=now[0].width;cam.height=now[0].height}window.swap=()=>{shots=next;n=0;out.drawImage(shots[0],0,0)};shots=now;n=0};
window.trials=()=>new Promise(r=>{const c=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=c;b.text().then(t=>r(JSON.parse(t).trials));return"about:blank#"};HTMLAnchorElement.prototype.click=()=>{};$("save").click()});}`;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };
const work = mkdtempSync(join(tmpdir(), "tarazu-bench-"));
async function runBuild({ name, lab, mode }) {
  const server = createServer((q, r) => { const u = q.url.split("?")[0], f = u.startsWith("/photo/") ? join(PHOTOS, u.slice(7)) : join(lab, u === "/" ? "index.html" : u); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "text/plain", "Cache-Control": "no-cache" }).end(readFileSync(f)); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const dir = mkdtempSync(join(work, "p-")), p = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + dir, "--no-first-run", "--window-size=500,1200", "about:blank"], { stdio: "ignore" });
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(150); try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"), ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); };
  const cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (js) => { const r = await cmd("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw Error(name + ": " + r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const until = async (js, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(20)) if (await run(js)) return; throw Error(name + " timed out: " + js); };
  await cmd("Page.enable");
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: PAGE });
  await cmd("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  await until(`!!window.$ && !!$("open") && !$("open").disabled`);
  await run(`scene(${JSON.stringify(scenes[0].spec)})`);
  await run(`$("open").click()`);
  await until(`!$("go").disabled`);
  if (mode) await run(`$("mode").value=${JSON.stringify(mode)}`);
  const go = async (spec) => {
    await cmd("Emulation.setCPUThrottlingRate", { rate: 1 }); // pictures are prepared at full speed
    await run(`scene(${JSON.stringify(spec)})`);
    await cmd("Emulation.setCPUThrottlingRate", { rate: SLOW });
    await sleep(250);
    const n = await run(`$("count").textContent`);
    await run(spec.lead ? `swap();new Promise(r=>setTimeout(r,${spec.lead})).then(()=>$("go").click())` : `$("go").click();swap()`);
    await until(`$("count").textContent!==${JSON.stringify(n)}`);
  };
  await go(scenes[0].spec); // warm-up, not counted
  const list = OUT || SET ? scenes : [];
  for (const s of list) await go(s.spec);
  const trials = (await run(`trials()`)).slice(1);
  await Promise.race([cmd("Browser.close"), sleep(1500)]);
  p.kill(); server.closeAllConnections(); server.close();
  return trials.map((t, i) => ({ ...t, build: name, scene: i, condition: scenes[i].condition, truth: scenes[i].truth, outcome: score(scenes[i].truth, t) }));
}
/** right, wrong, missed, refused, blank-ok, opened-one, or label */
function score(truth, t) {
  const same = (d) => t.digits !== null && (t.gtin14 ?? t.digits) === (/^\d+$/.test(d) ? d.padStart(14, "0") : d);
  if (truth === "two") return t.digits === null ? "no single choice" : "opened one";
  if (truth === "none") return t.digits === null ? "correctly nothing" : "WRONG";
  if (truth.startsWith("none:")) return t.digits === null ? "correctly nothing" : same(truth.slice(5)) ? "right" : "WRONG";
  return t.digits === null ? "missed" : same(truth.replace("label:", "")) ? "right" : "WRONG";
}
const rows = (await Promise.all(BUILDS.map(runBuild))).flat();
if (OUT) writeFileSync(OUT, JSON.stringify(rows));
const pct = (l, p) => { const a = l.map((r) => r.ms).filter((v) => v !== null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : "-"; };
const count = (l, o) => l.filter((r) => r.outcome === o).length;
console.log(`${PHOTOS ? "photos" : SET + " set"}, ${scenes.length} scenes, ${FPS} fps, slowed ${SLOW}x`);
for (const c of [...new Set(scenes.map((s) => s.condition)), null]) {
  const single = (r) => /^(right|missed|WRONG)$/.test(r.outcome) && !/^none/.test(r.truth);
  console.log(c ?? "ALL SINGLE PACKETS");
  for (const { name } of BUILDS) {
    const l = rows.filter((r) => r.build === name && (c ? r.condition === c : single(r))), o = {};
    for (const r of l) o[r.outcome] = (o[r.outcome] ?? 0) + 1;
    console.log("  " + name.padEnd(14), Object.entries(o).sort().map(([k, v]) => k + " " + v).join(", ").padEnd(44), "median", pct(l.filter((r) => r.outcome === "right"), 0.5), "p95", pct(l.filter((r) => r.outcome === "right"), 0.95));
  }
}
await sleep(300);
try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
process.exit(0);
