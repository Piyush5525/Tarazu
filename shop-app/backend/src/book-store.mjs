/* The shop book on the shop computer's disk: one file per shop that only grows.
   First line: which file this is. Every later line: the entries of one save, so a save is there completely or not at all.
   It answers the same calls as the stores in frontend/ledger/store.mjs. Only one server may use a folder at a time. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, truncateSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { LedgerError } from '../../frontend/ledger/rules.mjs';

export class FileStore {
  #dir; #shops = new Map();
  constructor(dir) { this.#dir = dir; mkdirSync(dir, { recursive: true }); }
  #shop(shopId) {
    if (!/^[\w-]{1,60}$/.test(shopId)) throw new LedgerError('OTHER_SHOP');
    if (this.#shops.has(shopId)) return this.#shops.get(shopId);
    const path = join(this.#dir, shopId + '.jsonl'); let raw = null; try { raw = readFileSync(path); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    // the power went off during a save: that save was never confirmed to anybody, so its half line goes
    const whole = raw ? raw.lastIndexOf(10) + 1 : 0; if (raw && whole < raw.length) truncateSync(path, whole);
    const s = { path, id: null, size: whole, entries: [], ids: new Set() };
    (whole ? raw.toString('utf8', 0, whole - 1).split('\n') : []).forEach((l, i) => {
      let v; try { v = JSON.parse(l); } catch { throw Error(`${path} is damaged at line ${i + 1}. Nothing was changed. Put back a copy of this file.`); }
      if (i) for (const e of v) { s.entries.push(e); s.ids.add(e.id); } else if (v?.tarazu === 'book/1' && v.id) s.id = v.id; else throw Error(`${path} is not a Tarazu shop book`);
    });
    if (!s.id) { s.id = randomUUID(); const head = JSON.stringify({ tarazu: 'book/1', id: s.id }) + '\n'; writeFileSync(path, head, { flush: true }); s.size = Buffer.byteLength(head); }
    this.#shops.set(shopId, s); return s;
  }
  /** Changes when the file is another one, so that a browser starts again from the beginning. */
  fileId(shopId) { return this.#shop(shopId).id; }
  async since(shopId, n) { return structuredClone(this.#shop(shopId).entries.slice(n)); }
  async append(shopId, entries, expect) {
    const s = this.#shop(shopId); if (s.entries.length !== expect || new Set(entries.map(e => e.id)).size !== entries.length || entries.some(e => s.ids.has(e.id))) throw new LedgerError('CHANGED');
    const line = Buffer.from(JSON.stringify(entries) + '\n');
    try { const f = await open(s.path, 'r+'); try { await f.write(line, 0, line.length, s.size); await f.sync(); } finally { await f.close(); } }
    catch (e) { try { truncateSync(s.path, s.size); } catch { } throw new LedgerError('STORAGE_FAILED', { reason: e.code }); }
    s.size += line.length; for (const e of structuredClone(entries)) { s.entries.push(e); s.ids.add(e.id); }
  }
  #side(shopId) { return join(this.#dir, shopId + '.devices.json'); }
  /** Which devices were here and when. Not part of the book. */
  async sync(shopId) { try { return JSON.parse(readFileSync(this.#side(shopId), 'utf8')); } catch { return null; } }
  async putSync(shopId, v) { const p = this.#side(shopId); writeFileSync(p + '.new', JSON.stringify(v)); renameSync(p + '.new', p); }
}
