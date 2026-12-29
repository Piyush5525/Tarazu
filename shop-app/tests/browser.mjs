/* A hidden Chrome with its own empty profile, for app-browser.mjs and scan-browser.mjs. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync); if (!CHROME) throw Error('Chrome not found. Set CHROME to its path.');
const root = fileURLToPath(new URL('../frontend/', import.meta.url)), profile = mkdtempSync(join(tmpdir(), 'tarazu-app-')), sleep = ms => new Promise(r => setTimeout(r, ms));
export const api = { answer: null }; // sync-browser.mjs puts the real backend here
export const outside = [], errors = []; let failed = 0, passed = 0; export const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
export const check = (name, ok, got) => { ok ? passed++ : failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(got))); };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' };
// The app keeps its names to itself. Only the copy of app.js served here hands them to the test.
const server = createServer((q, r) => { // also Chrome's proxy: anything for another address ends up here and is written down
  if (api.answer && q.url.startsWith('/api/')) return api.answer(q, r);
  if (!q.url.startsWith('/')) { outside.push(q.url); r.writeHead(502); return r.end(); }
  if (process.env.TARA_EAR && /^\/ear\/[\w.-]+\.(onnx|json|wasm|mjs|min\.js)$/.test(q.url)) { try { const b = readFileSync(join(process.env.TARA_EAR, q.url.slice(5))); r.writeHead(200, { 'content-type': TYPE[extname(q.url)] ?? 'application/octet-stream' }); return r.end(b); } catch { } }
  const f = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))); try { let b = readFileSync(f.endsWith('\\') || f.endsWith('/') ? f + 'index.html' : f); if (f.endsWith('app.js')) b = b.toString().trimEnd().replace(/\}$/, 'Object.assign(window, { A, st, TARA, put, take, billTotal, sc, given, offer });\n}'); r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? (f.endsWith('\\') || f.endsWith('/') ? 'text/html' : 'application/octet-stream') }); r.end(b); } catch { r.writeHead(404); r.end(); }
}); server.on('connect', (q, s) => { s.on('error', () => { }); outside.push(q.url); s.end('HTTP/1.1 502 no\r\n\r\n'); });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const port = server.address().port, url = `http://127.0.0.1:${port}/`;
const p = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, `--proxy-server=http://127.0.0.1:${port}`, '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', ...(process.env.CHROME_FLAGS?.split('|') ?? []), 'about:blank'], { stdio: 'ignore' }), ended = new Promise(r => p.on('exit', r));
process.on('exit', () => p.kill('SIGKILL')); // never leave Chrome behind
let dev; for (let i = 0; i < 100 && !dev; i++) { await sleep(100); try { dev = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { } }
export const own = () => outside.filter(u => !/google(apis)?\.com|gvt1\.com|gstatic/.test(u)); // Chrome's own housekeeping, listed at the end all the same

const HELP = `
window.until=async(f,what,ms=6000)=>{const t=performance.now();for(;;){let x;try{x=await f()}catch{}if(x)return x;if(performance.now()-t>ms)throw Error('waited too long for '+what+' | toast: '+document.querySelector('#toast')?.textContent+' | errors: '+[...document.querySelectorAll('.err')].map(e=>e.textContent).join(' '));await new Promise(r=>setTimeout(r,25))}};
window.q=s=>document.querySelector(s);window.act=async(a)=>{const b=await until(()=>[...document.querySelectorAll('[data-act="'+a+'"]')].filter(x=>!x.disabled).at(-1),'button '+a);b.click();return b};
window.form=async(id,v)=>{const f=await until(()=>q(id),'form '+id);for(const k in v){const e=f.elements[k];if(!e)throw Error('no field '+k);e.value=v[k];e.dispatchEvent(new Event('input',{bubbles:true}));if(e.value!==String(v[k]))throw Error('field '+k+' did not take '+v[k])}f.requestSubmit()};
window.none=()=>until(()=>!q('dialog.dlg'),'the window to close');
window.stockIn=async v=>{A.addstock();await form('#sf',v);await none()};
window.bill=async(items,pay,who)=>{A.bill();for(const [name,n] of items){const p=Shop.S.products.find(p=>p.name===name);for(let i=0;i<n;i++)put(p.id,Shop.prices(p.id)[0])}if(pay)await act('pay:'+pay);if(who){const w=await until(()=>q('#who'),'who');w.value=who;w.dispatchEvent(new Event('input'))}const n=Shop.bills(Shop.today()).length;await act('finish');await until(()=>Shop.bills(Shop.today()).length===n+1,'the bill');await act('close');await none();return Shop.bills(Shop.today()).map(b=>b.id)};
window.asked=async t=>{const n=TARA.v.msgs.length;TARA.ask(t);await until(()=>TARA.v.msgs.length>=n+2,'an answer to '+t);const m=TARA.v.msgs.at(-1);return [m.t,...(m.lines||[])].join(' / ')};
window.tzCount=()=>new Promise((ok,no)=>{const r=indexedDB.open('tarazu-ledger');r.onsuccess=()=>{const d=r.result;let n=0;const names=[...d.objectStoreNames];const t=d.transaction(names);names.forEach(s=>{const c=t.objectStore(s).count();c.onsuccess=()=>n+=c.result});t.oncomplete=()=>{d.close();ok(n)}};r.onerror=no});
window.day=()=>Shop.day(Shop.today());window.pid=n=>Shop.S.products.find(p=>p.name===n).id;window.sees=t=>document.querySelector('#main').innerText.replace(/\\s+/g,' ').includes(t);`;
/** host 'localhost' is a second device: Chrome keeps its storage apart from that of 127.0.0.1. */
export async function open(before = '', size = [1320, 900], host = '127.0.0.1') {
  const t = await (await fetch(`http://127.0.0.1:${dev}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const wait = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) return wait.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' ')); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async js => { const m = await cmd('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw Error(m.result.exceptionDetails.exception?.description); return m.result?.result?.value; };
  await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Page.addScriptToEvaluateOnNewDocument', { source: HELP + before }); await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const view = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }); await view(...size);
  const load = async () => { await cmd('Page.navigate', { url: url.replace('127.0.0.1', host) }); for (let i = 0; i < 200; i++) { try { if (await run(`return typeof A==='object'&&!!window.Book`)) return; } catch (e) { errors.last = e.message; } await sleep(50); } throw Error('the app did not start: ' + errors.join(' | ') + ' ' + errors.last + ' ' + JSON.stringify(await cmd('Runtime.evaluate', { expression: 'JSON.stringify([location.href, document.readyState, typeof A, typeof Book, [...document.scripts].map(s => s.src), document.body.innerText.slice(0, 200)])' }))); };
  const shot = async name => { if (!shots) return; await sleep(350); const r = await cmd('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  await load(); return { run, cmd, load, view, shot, close: () => cmd('Browser.close') };
}
export const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
/** Runs a test and always cleans up. */
export async function main(test) {
  try { await test(); } catch (e) { failed++; console.log('FAIL stopped: ' + e.message + ' ' + errors.join(' | ')); }
  p.kill('SIGKILL'); await ended; server.close(); server.closeAllConnections(); await sleep(400); try { rmSync(profile, { recursive: true, force: true }); } catch { }
  console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
}
