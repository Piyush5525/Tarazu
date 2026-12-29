/* The ledger's storage in real, hidden Chrome with its own empty profile: node tests/ledger-browser.mjs   Not a phone test. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync); if (!CHROME) throw Error('Chrome not found. Set CHROME to its path.');
const root = new URL('../frontend/ledger/', import.meta.url), profile = mkdtempSync(join(tmpdir(), 'tarazu-ledger-')), sleep = ms => new Promise(r => setTimeout(r, ms)); let failed = 0;
const check = (name, ok, got) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(got))); };
const server = createServer((q, r) => { const f = q.url.slice(1); if (/^[a-z]+\.mjs$/.test(f)) { try { const b = readFileSync(new URL(f, root)); r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(b); } catch { } } r.writeHead(q.url === '/' ? 200 : 404, { 'content-type': 'text/html' }); r.end('<!doctype html><title>t</title>'); });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${server.address().port}/`;
async function chrome() {
  const portFile = join(profile, 'DevToolsActivePort'); rmSync(portFile, { force: true });
  const p = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: 'ignore' }), ended = new Promise(r => p.on('exit', r));
  let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(portFile, 'utf8').split('\n')[0]; } catch { } }
  const tab = async () => {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const wait = new Map(); ws.onmessage = ({ data }) => { const m = JSON.parse(data); wait.get(m.id)?.(m); };
    const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const run = async js => { const m = await cmd('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception?.description); return m.result.result.value; };
    const ready = async () => { for (let i = 0; i < 100; i++) { try { if (await run(`return location.href.startsWith('http')&&document.readyState==='complete'`)) break; } catch { } await sleep(50); } await run(`const {Ledger}=await import('/ledger.mjs'),{BrowserStore}=await import('/store.mjs');window.store=new BrowserStore();window.l=new Ledger({shopId:'s',store,session:async()=>({id:'o',role:'owner'}),device:{id:'d',name:'d'}});window.sum=async()=>{const s=await l.snapshot();return [s.stock[0].onHand,s.facts.length,s.dues[0].paise]};`); };
    await ready(); return { run, reload: async () => { await cmd('Page.reload'); await sleep(200); await ready(); }, close: () => cmd('Browser.close') };
  };
  return { tab, ended, kill: () => p.kill('SIGKILL') };
}
try {
  let c = await chrome(), a = await c.tab(), b = await c.tab();
  await a.run(`await l.begin({name:'Test shop',practice:true});window.p=(await l.saveProduct({name:'Tea',unit:'pc'})).id;const u=(await l.addCustomer({name:'Test customer'})).id;await l.receive({productId:p,qty:10,costPaise:500});await l.sell({id:'one',lines:[{productId:p,qty:2,amountPaise:300}],payments:[],creditPaise:300,customerId:u})`);
  check('saved', JSON.stringify(await a.run('return sum()')) === '[8,2,300]', await a.run('return sum()'));
  check('another tab sees it', JSON.stringify(await b.run('return sum()')) === '[8,2,300]');
  await a.reload(); check('still there after a reload', JSON.stringify(await a.run('return sum()')) === '[8,2,300]', await a.run('return sum()'));
  const race = `const p=(await l.snapshot()).products[0].id;const r=await Promise.allSettled(Array.from({length:8},()=>l.sell({lines:[{productId:p,qty:1,amountPaise:100}]})));return r.map(x=>x.status==='fulfilled'?'ok':x.reason.code)`, all = (await Promise.all([a.run(race), b.run(race)])).flat();
  check('two tabs sell 16 of 8 packets at once: 8 saved, 8 refused', all.filter(x => x === 'ok').length === 8 && all.filter(x => x === 'NOT_ENOUGH_STOCK').length === 8, all);
  check('both tabs then agree', JSON.stringify([await a.run('return sum()'), await b.run('return sum()')]) === '[[0,10,300],[0,10,300]]', [await a.run('return sum()'), await b.run('return sum()')]);
  check('the same bill sent again is not saved twice', await a.run(`const s=await l.snapshot(),f=s.facts.find(x=>x.id==='one');return (await l.sell({id:'one',lines:[{productId:s.products[0].id,qty:2,amountPaise:300}],payments:[],creditPaise:300,customerId:f.customerId})).repeated`));
  check('a save that breaks half way saves nothing', await a.run(`const n=(await store.since('s',0)).length;let code;try{await store.append('s',[{id:'h1'},{id:'one'}],n)}catch(e){code=e.code}return code==='STORAGE_FAILED'&&(await store.since('s',0)).length===n`));
  c.kill(); await c.ended; await sleep(500); c = await chrome(); a = await c.tab(); check('still there after Chrome was killed and opened again', JSON.stringify(await a.run('return sum()')) === '[0,10,300]', await a.run('return sum()'));
  const ms = await a.run(`const p=(await l.snapshot()).products[0].id,{Ledger}=await import('/ledger.mjs');const all=await store.since('s',0),shop=all[0],n=all.length,t=all.find(e=>e.type==='SALE');await store.append('s',Array.from({length:10000},(_,i)=>({...t,id:'big'+i,n:n+1+i,ask:'',at:t.at-i})),n);const x=new Ledger({shopId:'s',store,session:async()=>({id:'o',role:'owner'}),device:{id:'d',name:'d'}});let q=performance.now();await x.snapshot();const open=performance.now()-q;q=performance.now();await x.addCustomer({name:'n'});return [Math.round(open),Math.round(performance.now()-q)]`);
  console.log(`NOTE with 10,000 bills on this laptop: ${ms[0]} ms to open, ${ms[1]} ms to save one entry`);
  a.close(); await c.ended;
} finally { server.close(); await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch { } }
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
