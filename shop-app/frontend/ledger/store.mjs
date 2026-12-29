/* Where the entries are kept. Both versions can only read and add: no change, no delete.
   append() saves all or nothing, and only if nobody saved in between (`expect` = how many entries the caller had seen). */
import { LedgerError } from './rules.mjs';

export class MemoryStore {
  #shops = new Map(); #sync = new Map();
  async since(shopId, n) { return structuredClone((this.#shops.get(shopId) ?? []).slice(n)); }
  async append(shopId, entries, expect) {
    const all = this.#shops.get(shopId) ?? []; if (all.length !== expect) throw new LedgerError('CHANGED');
    const ids = new Set(all.map(e => e.id)); for (const e of entries) { if (ids.has(e.id)) throw new LedgerError('CHANGED'); ids.add(e.id); }
    this.#shops.set(shopId, [...all, ...structuredClone(entries)]);
  }
  async sync(shopId) { return structuredClone(this.#sync.get(shopId) ?? null); }
  async putSync(shopId, v) { this.#sync.set(shopId, structuredClone(v)); }
}

const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** In the browser, on this device. */
export class BrowserStore {
  #name; #opening = null;
  constructor(name = 'tarazu-ledger') { this.#name = name; }
  #db() {
    return this.#opening ??= new Promise((ok, no) => {
      const r = indexedDB.open(this.#name, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('entries', { keyPath: ['shopId', 'seq'] }).createIndex('id', ['shopId', 'entry.id'], { unique: true }); r.result.createObjectStore('sync', { keyPath: 'shopId' }); };
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); this.#opening = null; }; db.onclose = () => { this.#opening = null; }; ok(db); };
      r.onerror = () => no(r.error);
    }).catch(e => { this.#opening = null; throw e; });
  }
  /* Ends only after the browser has committed. Any failure saves nothing. */
  async #run(name, mode, work) {
    try {
      const tx = (await this.#db()).transaction(name, mode, { durability: 'strict' }), end = new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = () => no(tx.error ?? Error('aborted')); }); end.catch(() => { });
      let out; try { out = await work(tx.objectStore(name)); } catch (e) { try { tx.abort(); } catch { } throw e; }
      await end; return out;
    } catch (e) { throw e instanceof LedgerError ? e : new LedgerError('STORAGE_FAILED', { reason: e?.name }); }
  }
  async since(shopId, n) { return (await this.#run('entries', 'readonly', s => done(s.getAll(IDBKeyRange.bound([shopId, n + 1], [shopId, Infinity]))))).map(x => x.entry); }
  append(shopId, entries, expect) {
    return this.#run('entries', 'readwrite', async s => {
      if (await done(s.count(IDBKeyRange.bound([shopId, 0], [shopId, Infinity]))) !== expect) throw new LedgerError('CHANGED');
      await Promise.all(entries.map((entry, i) => done(s.add({ shopId, seq: expect + 1 + i, entry }))));
    });
  }
  async sync(shopId) { return (await this.#run('sync', 'readonly', s => done(s.get(shopId))))?.value ?? null; }
  async putSync(shopId, value) { await this.#run('sync', 'readwrite', s => done(s.put({ shopId, value }))); }
  async close() { const o = this.#opening; this.#opening = null; (await o?.catch(() => null))?.close(); }
}
