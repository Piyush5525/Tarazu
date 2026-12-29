/* Keeps the shop book of this browser and the one on the shop computer the same (backend/src/book.mjs).
   Saving never waits for this: an entry is safe in the browser first and goes over when the computer answers.
   state: 'off' not tried yet | 'on' both are the same | 'away' the computer did not answer | 'other' it keeps another shop's book | 'refused' some entries were not taken */
export class BookSync {
  #o; #file = null; #after = 0; #sent = 0; #refused = new Map(); #run = null; #again = false; #timer = 0;
  state = 'off'; at = null; devices = []; otherName = ''; waiting = 0;
  get refused() { return [...this.#refused].map(([id, code]) => ({ id, code })); }
  /** onNew(): others have saved something. onState(): the text on the screen may be old. */
  constructor({ ledger, device, fetch = (...a) => globalThis.fetch(...a), url = '/api/book/sync', onNew = async () => { }, onState = () => { } }) { this.#o = { ledger, device, fetch, url, onNew, onState }; }

  /** One exchange. Calls during one lead to exactly one more. Never throws. */
  now() {
    if (this.#run) { this.#again = true; return this.#run; }
    return this.#run = (async () => { do { this.#again = false; await this.#once(); } while (this.#again); })().finally(() => { this.#run = null; });
  }
  async #ask(entries, shop) {
    const { ledger, device, fetch, url } = this.#o;
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shopId: ledger.shopId, device, shop, file: this.#file, after: this.#after, entries }), signal: AbortSignal.timeout(20000) });
    const v = await r.json(); if (r.status === 409 && v.error === 'OTHER_BOOK') { this.otherName = v.name; throw Object.assign(Error(), { state: 'other' }); } if (!r.ok) throw Error(v.error); return v;
  }
  async #once() {
    const { ledger, onNew, onState } = this.#o, before = JSON.stringify([this.state, this.waiting, this.devices.map(d => d.id), this.#refused.size]); let mine = null;
    try {
      const read = () => ledger.look((s, all) => [structuredClone(all.find(e => e.type === 'SHOP') ?? null), structuredClone(all.slice(this.#sent)), all.length]);
      let [shop, fresh, total] = await read(); mine = total; let a = await this.#ask(fresh, shop);
      if (this.#file && a.file !== this.#file || a.count < this.#after) { this.#file = null; this.#after = this.#sent = 0; [shop, fresh, total] = await read(); a = await this.#ask(fresh, shop); } // the file on the computer was replaced: compare everything again
      for (const x of a.refused) this.#refused.set(x.id, x.code);
      // a new browser takes over the shop's book. Without one on the computer, it starts its own
      if (a.shop && a.entries.length) { const m = await ledger.merge(a.entries); for (const x of m.refused) this.#refused.set(x.id, x.code); if (m.added) await onNew(); }
      this.#file = a.file; this.#after = a.count; this.#sent = total; this.at = a.at; this.devices = a.devices; this.state = this.#refused.size ? 'refused' : 'on';
      if (a.shop) await ledger.noteSync({ lastSuccessAt: a.at, offline: false, devices: a.devices });
    } catch (e) {
      if (e?.code === 'NOT_SIGNED_IN') return; this.state = e?.state ?? 'away';
      if (this.at) await ledger.noteSync({ lastSuccessAt: this.at, offline: true, devices: this.devices }).catch(() => { }); // Tara and the reports say so
    }
    this.waiting = this.state === 'on' || this.state === 'refused' || mine === null ? 0 : mine - this.#sent;
    if (before !== JSON.stringify([this.state, this.waiting, this.devices.map(d => d.id), this.#refused.size])) onState();
  }
  start(every = 5000) { this.stop(); const tick = async () => { if (!globalThis.document?.hidden) await this.now(); if (this.#timer) this.#timer = setTimeout(tick, every); }; this.#timer = setTimeout(tick, every); }
  stop() { clearTimeout(this.#timer); this.#timer = 0; }
}
