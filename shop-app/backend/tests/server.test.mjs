/* The app's backend with made-up shops in empty folders: node --test backend/tests/server.test.mjs   (after npm run build:tara) */
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { appServer } from '../src/server.mjs';
import { FileStore } from '../src/book-store.mjs';
import { Ledger } from '../../frontend/ledger/ledger.mjs';
import { MemoryStore } from '../../frontend/ledger/store.mjs';
import { BookSync } from '../../frontend/ledger/sync.mjs';
import { eventProblem, mappingView, sameHeads, sameItem } from '../../frontend/ledger/scanner-rules.js';
const linkRules = { eventProblem, mappingView, sameHeads, sameItem }, dirs = [], open = [], folder = () => { const d = mkdtempSync(join(tmpdir(), 'tarazu-book-')); dirs.push(d); return d; };
const serve = async (data = folder(), more = {}) => { const s = await appServer({ data, ...more }); await new Promise(r => s.listen(0, '127.0.0.1', r)); open.push(s); return { data, base: `http://127.0.0.1:${s.address().port}`, stop: () => new Promise(r => { s.close(r); s.closeAllConnections(); }) }; };
after(() => { for (const s of open) { s.close(); s.closeAllConnections(); } for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
let clock = Date.parse('2026-12-29T10:00:00+05:30');
const phone = (id, where, role = 'owner') => { const p = { where, news: 0, role }; p.ledger = new Ledger({ shopId: 'shop-1', store: new MemoryStore(), session: async () => ({ id: role, role: p.role }), device: { id, name: id }, clock: () => clock += 1000, linkRules }); p.sync = new BookSync({ ledger: p.ledger, device: { id, name: id }, fetch: (u, o) => fetch(p.where.base + u, o), onNew: async () => { p.news++; } }); return p; };
const stock = async p => (await p.ledger.snapshot()).stock.map(s => s.onHand), ids = p => p.ledger.look((s, all) => all.map(e => e.id).sort());
const shop = async where => { const a = phone('a', where); await a.sync.now(); await a.ledger.begin({ id: 'begin', name: 'Made-up shop', practice: true }); await a.ledger.saveProduct({ id: 'tea', name: 'Tea', unit: 'pc' }); await a.ledger.receive({ id: 'b1', productId: 'tea', qty: 10, costPaise: 400 }); await a.sync.now(); return a; };
const sell = (p, qty, id) => p.ledger.sell({ id, lines: [{ productId: 'tea', qty, amountPaise: qty * 50 }] });

test('a new browser gets the book, and sales go both ways', async () => {
  const w = await serve(), a = await shop(w), b = phone('b', w, 'helper'); assert.equal(a.sync.state, 'on'); await b.sync.now(); assert.equal(b.news, 1); assert.deepEqual(await stock(b), [10]);
  await sell(a, 1); await sell(b, 2); await a.sync.now(); await b.sync.now(); await a.sync.now(); assert.deepEqual([await stock(a), await stock(b)], [[7], [7]]); assert.deepEqual(await ids(a), await ids(b)); assert.deepEqual(a.sync.devices.map(d => d.id).sort(), ['a', 'b']);
  const news = a.news; await a.sync.now(); assert.equal(a.news, news, 'nothing new, so nothing is drawn again');
});
test('without the computer selling goes on, and later everything arrives once', async () => {
  const w = await serve(), a = await shop(w); await w.stop(); await sell(a, 3, 's1'); await a.sync.now(); assert.deepEqual([a.sync.state, a.sync.waiting], ['away', 1]); assert.equal((await a.ledger.snapshot()).sync.offline, true);
  a.where = await serve(w.data); await a.sync.now(); await a.sync.now(); assert.deepEqual([a.sync.state, a.sync.waiting], ['on', 0]); assert.equal((await a.ledger.snapshot()).sync.offline, false);
  const c = phone('c', a.where); await c.sync.now(); assert.deepEqual(await stock(c), [7]); assert.deepEqual(await ids(c), await ids(a));
});
test('the books of two shops are never mixed', async () => {
  const w = await serve(), a = await shop(w), other = phone('x', w); await other.ledger.begin({ id: 'begin', name: 'Another shop', practice: true }); await other.ledger.saveProduct({ id: 'oil', name: 'Oil', unit: 'pc' });
  await other.sync.now(); assert.deepEqual([other.sync.state, other.sync.otherName], ['other', 'Made-up shop']); assert.equal((await ids(other)).length, 2); await a.sync.now(); assert.equal((await ids(a)).length, 3);
  await a.ledger.rename({ name: 'New name' }); await a.sync.now(); await other.sync.now(); assert.equal(other.sync.otherName, 'New name'); const c = phone('c', w); await c.sync.now(); assert.equal((await c.ledger.snapshot()).shop.name, 'New name'); c.role = 'helper'; await assert.rejects(c.ledger.rename({ name: 'No' }), { code: 'NOT_ALLOWED' });
});
test('a lost or older file on the computer is filled again from the browser', async () => {
  const w = await serve(), a = await shop(w), old = readFileSync(join(w.data, 'shop-1.jsonl')); await sell(a, 1); await a.sync.now(); await w.stop();
  a.where = await serve(); await a.sync.now(); assert.equal(a.sync.state, 'on'); const b = phone('b', a.where); await b.sync.now(); assert.deepEqual(await ids(b), await ids(a)); await a.where.stop();
  const d = folder(); writeFileSync(join(d, 'shop-1.jsonl'), old); const e = phone('a2', await serve(d)); await e.sync.now(); a.where = e.where; await a.sync.now(); await e.sync.now(); assert.deepEqual(await stock(e), [9]);
});
test('the file: a half-written save is dropped, damage is refused, other entries stay', async () => {
  const w = await serve(); await shop(w); await w.stop(); const f = join(w.data, 'shop-1.jsonl'), good = readFileSync(f); appendFileSync(f, '[{"v":1,"id":"half');
  assert.equal((await new FileStore(w.data).since('shop-1', 0)).length, 3); assert.deepEqual(readFileSync(f), good); writeFileSync(f, good.toString().replace('[{', '{{')); await assert.rejects(appServer({ data: w.data }), /damaged at line 2/);
});
test('a helper cannot write what only the owner may, and it is told', async () => {
  const w = await serve(), a = await shop(w), b = phone('b', w); await b.sync.now(); await b.ledger.addCustomer({ id: 'cu', name: 'Test' }); const s = (await b.ledger.entries()).at(-1);
  const r = await (await fetch(w.base + '/api/book/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shopId: 'shop-1', device: { id: 'b', name: 'b' }, shop: (await a.ledger.entries())[0], file: null, after: 0, entries: [s, { ...s, id: 'due', type: 'CREDIT', paise: 500, by: { id: 'h', role: 'helper' } }] }) })).json();
  assert.deepEqual(r.refused, [{ id: 'due', code: 'NOT_ALLOWED' }]); assert.equal(r.count, 4);
});
test('one address for the app and its services, closed to other pages', async () => {
  const w = await serve(undefined, { ear: null }), get = (path, headers = {}, method = 'GET') => new Promise((ok, no) => { const u = new URL(w.base), q = request({ host: u.hostname, port: u.port, path, method, headers }, r => { let t = ''; r.on('data', d => { t += d; }); r.on('end', () => ok([r.statusCode, r.headers['content-type'] ?? '', t])); }); q.on('error', no); q.end(); });
  const page = await get('/'); assert.equal(page[0], 200); assert.match(page[2], /ledger\/book\.mjs/); assert.match((await get('/ledger/book.mjs'))[1], /javascript/); assert.match((await get('/scanner/reader.wasm'))[1], /wasm/);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/../data/shop-1.jsonl', '/ear/wake.json', '/none', '/api/none']) assert.equal((await get(p))[0], 404, p);
  assert.notEqual((await get('/api/tara/wake'))[0], 404); assert.equal((await get('/api/book/sync'))[0], 405);
  assert.equal((await get('/', { host: 'evil.example' }))[0], 403); assert.equal((await get('/api/book/sync', { origin: 'http://evil.example', 'content-type': 'application/json' }, 'POST'))[0], 403); assert.equal((await get('/api/book/sync', { 'content-type': 'text/plain' }, 'POST'))[0], 415);
});
test('the "Hello Tara" files can come from another folder, and nothing else from it', async () => {
  const ear = folder(); writeFileSync(join(ear, 'wake.json'), '{"made":"up"}'); writeFileSync(join(ear, 'secret.txt'), 'no'); const w = await serve(undefined, { ear });
  assert.equal(await (await fetch(w.base + '/ear/wake.json')).text(), '{"made":"up"}'); assert.equal((await fetch(w.base + '/ear/secret.txt')).status, 404);
});
