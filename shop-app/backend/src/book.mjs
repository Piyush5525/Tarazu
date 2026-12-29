/* POST /api/book/sync: a browser gives what it has saved and gets what the others saved.
     asks    { shopId, device: { id, name }, shop: its SHOP entry or null, file: the `file` of the last answer or null, after: how many entries it has read here, entries: [...] }
     answers { file, shop, count, entries, refused: [{ id, code }], devices: [{ id, name, lastSeenAt }], at }
   409 OTHER_BOOK: that browser keeps the book of another shop. The two are never mixed.
   The rules are those of the shop book itself (Ledger.merge). There is no login yet: who made an entry is what the browser says. */
import { Ledger } from '../../frontend/ledger/ledger.mjs';
import { LedgerError, canonical, project } from '../../frontend/ledger/rules.mjs';

const MAX = 64 * 1024 * 1024, text = (v, n = 80) => typeof v === 'string' && v.length > 0 && v.length <= n, fail = (status, code, more) => Object.assign(Error(code), { status, code, more });
const body = req => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { if ((n += d.length) > MAX) { no(fail(413, 'TOO_LARGE')); req.pause(); } else c.push(d); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString('utf8'))); } catch { no(fail(400, 'BAD_REQUEST')); } }); req.on('error', no); });

export function bookHandler({ store, linkRules, shopId = 'shop-1', clock = Date.now }) {
  const ledger = new Ledger({ shopId, store, session: async () => ({ id: 'server', role: 'owner' }), device: { id: 'server', name: 'Shop computer' }, clock, linkRules });
  let turn = Promise.resolve(); const next = work => { const run = turn.then(work); turn = run.catch(() => { }); return run; };
  async function sync(a) {
    if (!a || a.shopId !== shopId || !text(a.device?.id) || !text(a.device.name) || !Array.isArray(a.entries) || !Number.isSafeInteger(a.after) || a.after < 0) throw fail(400, 'BAD_REQUEST');
    const file = store.fileId(shopId), shopOf = async () => (await store.since(shopId, 0)).find(e => e.type === 'SHOP') ?? null; let shop = await shopOf();
    if (shop && a.shop && canonical(shop) !== canonical(a.shop)) throw fail(409, 'OTHER_BOOK', { name: project(await store.since(shopId, 0)).shop.name });
    let refused = []; if (a.entries.length) { if (!a.shop) throw fail(400, 'BAD_REQUEST'); refused = (await ledger.merge(a.entries)).refused; shop ??= await shopOf(); }
    const all = await store.since(shopId, 0), known = a.file === file && a.after <= all.length, at = clock();
    // a device that has never saved anything cannot be missing entries
    const wrote = new Set(all.map(e => e.deviceId)), old = (await store.sync(shopId))?.devices ?? [], devices = [...old.filter(d => d.id !== a.device.id), { id: a.device.id, name: a.device.name, lastSeenAt: at }];
    if (shop && (at - (old.find(d => d.id === a.device.id)?.lastSeenAt ?? 0) > 30000 || a.entries.length)) await store.putSync(shopId, { devices });
    return { file, shop, count: all.length, entries: known ? all.slice(a.after) : all, refused, devices: devices.filter(d => wrote.has(d.id)), at };
  }
  return async (req, res) => {
    if (new URL(req.url, 'http://x').pathname !== '/api/book/sync') return false;
    const send = (status, v) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(status === 405 && { allow: 'POST' }), ...(status === 413 && { connection: 'close' }) }); res.end(JSON.stringify(v)); return true; };
    if (req.method !== 'POST') return send(405, { error: 'USE_POST' });
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return send(415, { error: 'SEND_JSON' });
    try { const a = await body(req); return send(200, await next(() => sync(a))); }
    catch (e) { if (e.status) return send(e.status, { error: e.code, ...e.more }); if (e instanceof LedgerError && e.code !== 'STORAGE_FAILED') return send(400, { error: e.code }); console.error('book:', e.message); return send(500, { error: 'STORAGE_FAILED' }); }
  };
}
