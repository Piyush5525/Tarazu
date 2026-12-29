/* The shop ledger: every way to write into the books, for one shop on one device.
   Each call takes an optional `id`. The same id with the same content saves once, so a double tap or a retry is safe.
   Calls answer { id, at, repeated } and throw a LedgerError with a `code`. Nothing is saved when one is thrown. */
import { CANCELS, LedgerError, WHY, canonical, dayOf, lastDay, problem, project, snapshot, takeForCount, takeForReturn, takeForSale, takeForWriteOff, unknownIn } from './rules.mjs';

const sum = l => l.reduce((s, x) => s + x.paise, 0), no = (code, detail) => { throw new LedgerError(code, detail); };

export class Ledger {
  #o; #entries = []; #state = project([]); #turn = Promise.resolve();
  /** session(shopId) -> { id, role: 'owner' | 'helper', changes? } or null, from the app's login. device: { id, name }.
   *  linkRules: eventProblem, mappingView, sameHeads and sameItem from the scanner's backend/products/mappings.js. */
  constructor({ shopId, store, session, device, clock = Date.now, newId = () => crypto.randomUUID(), linkRules = null }) { this.#o = { shopId, store, session, device, clock, newId, linkRules }; }
  get shopId() { return this.#o.shopId; }
  /** Who is signed in, or null. Asked again every time. */
  async person() { const p = await this.#o.session(this.#o.shopId); return p && typeof p.id === 'string' && p.id && ['owner', 'helper'].includes(p.role) ? { id: p.id, role: p.role, ...(p.changes && { changes: { ...p.changes } }) } : null; }
  async #signedIn(owner) { const p = await this.person(); if (!p) no('NOT_SIGNED_IN'); if (owner && p.role !== 'owner') no('NOT_ALLOWED'); return p; }
  async #load() { const fresh = await this.#o.store.since(this.#o.shopId, this.#entries.length); if (fresh.length) { this.#entries = [...this.#entries, ...fresh]; this.#state = project(this.#entries); } return this.#state; }
  #next(work) { const run = this.#turn.then(work); this.#turn = run.catch(() => { }); return run; } // one at a time

  #write(type, { id, ...ask }, make, owner = false) {
    ask = structuredClone(ask); // later changes to a cart on the screen do not reach a saved bill
    return this.#next(async () => {
      const { shopId, store, device, clock, newId } = this.#o, person = await this.#signedIn(owner), key = canonical({ type, ask }); id ??= newId();
      for (let i = 0; i < 20; i++) {
        const s = await this.#load(), old = s.byId.get(id);
        if (old) return old.ask === key ? { id, at: old.at, repeated: true } : no('ID_REUSED');
        if (!s.shop && type !== 'SHOP') no('NO_SHOP');
        // `also`: entries that belong to this one, such as a new product with its first stock. All are saved together, or none.
        const at = clock(), { also = [], ...body } = make(s, id, at, person), n = 1 + this.#entries.reduce((m, e) => e.deviceId === device.id ? Math.max(m, e.n) : m, 0);
        const all = [...also.map(x => ({ ask: 'with:' + id, ...x })), { type, id, ask: key, ...body }].map((x, i) => ({ v: 1, shopId, at, deviceId: device.id, n: n + i, by: { id: person.id, role: person.role }, ...x })), e = all.at(-1);
        for (const x of all) { const bad = problem(x, shopId); if (bad) no(bad); if (s.byId.has(x.id)) no('ID_REUSED'); }
        const after = project([...this.#entries, ...all]); for (const x of all) { const lost = unknownIn(x, after); if (lost) no('NOT_FOUND', { what: lost }); }
        for (const b of after.batches.values()) if (b.qty < 0 && b.qty < (s.batches.get(b.id)?.qty ?? 0)) no('GOODS_ALREADY_GONE', { batchId: b.id });
        if (type === 'CANCEL') for (const x of this.#entries) if (x.type !== 'CANCEL' && !after.cancelled.has(x.id) && !(x.type === 'RETURN' && after.cancelled.has(x.saleId))) { const g = x.type === 'SALE' || x.type === 'RETURN' ? x.lines : x.type === 'COUNT' ? x.changes : x.type === 'WRITE_OFF' ? [x] : []; if (g.some(l => l.batchId === e.targetId)) no('GOODS_ALREADY_GONE', { batchId: e.targetId }); }
        try { await store.append(shopId, all, this.#entries.length); } catch (x) { if (x.code === 'CHANGED') continue; throw x; } // another tab was faster: look again, then decide again
        this.#entries = [...this.#entries, ...all]; this.#state = after; return { id, at, repeated: false };
      }
      no('BUSY');
    });
  }

  /* Setting up */
  begin({ name, practice, ...r }) { return this.#write('SHOP', { ...r, name, practice }, s => s.shop ? no('SHOP_EXISTS') : { name, practice }, true); }
  /** Another name for the shop. The first one stays in the book. */
  rename({ id, name }) { return this.#write('RENAME', { id, name }, () => ({ name }), true); }
  /** A new product, or changes to one when productId is given. Every flavour and size is its own product. */
  saveProduct({ id, productId, ...set }) { return this.#write('PRODUCT', { id, productId, ...set }, (s, id, at) => { if (productId && !s.products.has(productId)) no('UNKNOWN_PRODUCT'); if (productId) return { productId, set }; if (!set.name || !set.unit) no('BAD_ENTRY'); return { productId: id, set: { since: dayOf(at), ...set } }; }); }
  addCustomer({ id, name }) { return this.#write('CUSTOMER', { id, name }, (s, id) => ({ customerId: id, name })); }

  /* Goods */
  /** costPaise is for all of qty; null when not known. date: { kind: 'expiry' | 'best_before', exact: 'day' | 'month', value }, or null when not read. The new batch has the id of this entry. */
  receive({ id, ...a }) { return this.receiveAll({ id, rows: [a] }); }
  /** Several at once, saved together or not at all. A row has a productId, or `product` for a new one (the same new name twice is one product).
   *  barcode: { key, rawBarcode } is kept as a link that nobody has confirmed yet: the scanner's own check of links comes later. */
  receiveAll({ id, rows }) {
    return this.#write('STOCK_IN', { id, rows }, (s, id, at, by) => {
      if (!rows?.length) no('BAD_ENTRY'); const also = [], made = new Map(), linked = new Map(); let main;
      rows.forEach((a, i) => {
        const own = i === rows.length - 1 ? id : id + ':' + i; let productId = a.productId, name = s.products.get(productId)?.name;
        if (!productId) { const p = a.product; if (!p?.name || !p.unit) no('BAD_ENTRY'); name = p.name; productId = made.get(name.toLowerCase()); if (!productId) { productId = own + ':product'; made.set(name.toLowerCase(), productId); also.push({ type: 'PRODUCT', id: productId, productId, set: { since: dayOf(at), ...p } }); } }
        else if (!name) no('UNKNOWN_PRODUCT');
        if (a.date && lastDay(a.date) < dayOf(at)) no('DATE_HAS_PASSED');
        if (a.barcode && linked.get(a.barcode.key) !== productId) {
          const v = (this.#o.linkRules ?? no('NO_LINK_RULES')).mappingView(s.links.filter(l => l.key === a.barcode.key)); if (v.status === 'conflict' || linked.has(a.barcode.key) || v.link && v.link.productId !== productId) no('BARCODE_TAKEN');
          if (!v.link) { const eventId = own + ':link', link = { shopId: this.#o.shopId, eventId, type: 'LINK', key: a.barcode.key, productId, variantId: null, product: { name, brand: null, variant: null, packSize: null, packUnit: null }, source: 'person', verificationStatus: 'unverified', checked: [], parents: v.heads, rawBarcode: a.barcode.rawBarcode, barcodeFormat: '', confirmedBy: null, deviceId: this.#o.device.id, createdAt: new Date(at).toISOString() }; const bad = this.#linkProblem({ link, by }, s.links); if (bad) no(bad); also.push({ type: 'LINK', id: 'link:' + eventId, link }); }
          linked.set(a.barcode.key, productId);
        }
        const e = { productId, qty: a.qty, costPaise: a.costPaise ?? null, date: a.date ?? null, noDateOnPack: a.noDateOnPack ?? false, mrpPaise: a.mrpPaise ?? null, pricePaise: a.pricePaise ?? null, lot: a.lot ?? null };
        if (own === id) main = e; else also.push({ type: 'STOCK_IN', id: own, ...e });
      });
      return { ...main, also };
    });
  }
  writeOff({ id, batchId, qty, why }) { return this.#write('WRITE_OFF', { id, batchId, qty, why }, s => { const b = s.batches.get(batchId); if (!b) no('NOT_FOUND', { what: 'batch ' + batchId }); if (!(Number.isSafeInteger(qty) && qty > 0) || !WHY.includes(why)) no('BAD_ENTRY'); if (qty > b.qty) no('NOT_ENOUGH_STOCK', { available: b.qty }); return { productId: b.productId, batchId, qty, why, costPaise: takeForWriteOff(b, qty) }; }); }
  /** batches: [{ batchId, qty }] as counted. Every batch that should have goods must be in it. */
  count({ id, productId, batches }) {
    return this.#write('COUNT', { id, productId, batches }, s => {
      const own = [...s.batches.values()].filter(b => b.productId === productId), said = new Map(batches.map(b => [b.batchId, b.qty])), missing = own.filter(b => b.qty !== 0 && !said.has(b.id)).map(b => b.id);
      if (missing.length) no('COUNT_ALL_BATCHES', { missing }); if (said.size !== batches.length || [...said].some(([b, n]) => !own.some(o => o.id === b) || !Number.isSafeInteger(n) || n < 0)) no('BAD_ENTRY');
      return { productId, changes: own.filter(b => said.has(b.id) && said.get(b.id) !== b.qty).map(b => takeForCount(b, said.get(b.id))) };
    });
  }
  /** The count of this product is not trusted. Its stock is "not known" until somebody counts. */
  doubt({ id, productId }) { return this.#write('DOUBT', { id, productId }, () => ({ productId })); }

  /* Bills */
  /** lines: [{ productId, qty, amountPaise, discountPaise?, pricePaise?, batchId? }]. payments: [{ way: 'cash' | 'upi' | 'unknown', paise }]. No payments given: how they paid is not known. */
  /** newCustomer: a name that is written down together with the bill. */
  sell({ id, lines, payments, creditPaise = 0, customerId = null, newCustomer = null }) {
    return this.#write('SALE', { id, lines, payments, creditPaise, customerId, newCustomer }, (s, id, at) => {
      if (!lines?.length) no('EMPTY_BILL'); const got = takeForSale(s, lines, dayOf(at)), bill = got.reduce((t, l) => t + l.amountPaise - l.discountPaise, 0);
      const also = newCustomer && !customerId ? [{ type: 'CUSTOMER', id: id + ':customer', customerId: id + ':customer', name: newCustomer }] : [], who = also[0]?.customerId ?? customerId;
      if (creditPaise && !who) no('WHO_OWES'); const pay = (payments ?? [{ way: 'unknown', paise: bill - creditPaise }]).filter(p => p.paise !== 0);
      if (sum(pay) + creditPaise !== bill) no('PAYMENT_DOES_NOT_MATCH', { billPaise: bill }); return { lines: got, payments: pay, creditPaise, customerId: who, also };
    });
  }
  /** Goods that came back. It counts on the day they came back. lines: [{ productId, qty, restocked, row? }]. refunds and creditCutPaise must add up to the goods; the error says how much that is. */
  giveBack({ id, saleId, lines, refunds = [], creditCutPaise = 0 }) {
    return this.#write('RETURN', { id, saleId, lines, refunds, creditCutPaise }, s => {
      const sale = s.sales.get(saleId); if (!sale) no('NOT_FOUND', { what: 'sale ' + saleId }); if (!lines?.length) no('BAD_ENTRY');
      const got = takeForReturn(sale, lines), goods = got.reduce((t, l) => t + l.amountPaise, 0), back = refunds.filter(p => p.paise !== 0), left = sale.credit - sale.cut - creditCutPaise;
      if (sum(back) + creditCutPaise !== goods) no('REFUND_DOES_NOT_MATCH', { goodsPaise: goods }); if (left < 0) no('CREDIT_CUT_TOO_HIGH', { atMostPaise: sale.credit - sale.cut });
      // no money goes back for goods that were never paid for
      const due = sale.customerId ? Math.max(0, s.dues.get(sale.customerId) - creditCutPaise) : 0, most = sale.paid - sale.refunded + Math.max(0, left - due); if (sum(back) > most) no('REFUND_TOO_HIGH', { atMostPaise: Math.max(0, most) });
      return { saleId, lines: got, refunds: back, creditCutPaise };
    });
  }
  /** Takes a wrong entry out, as if it never happened. The entry itself stays. Goods that came back are giveBack(), not this. */
  cancel({ id, targetId }) { return this.#write('CANCEL', { id, targetId }, s => { if (!CANCELS.includes(s.byId.get(targetId)?.type)) no('NOT_FOUND', { what: 'entry ' + targetId }); if (s.cancelled.has(targetId)) no('ALREADY_CANCELLED'); return { targetId }; }, true); }

  /* Udhaar */
  /** Paying more than is due needs advance: true. */
  repay({ id, customerId, paise, way, advance = false }) { return this.#write('REPAYMENT', { id, customerId, paise, way, advance }, s => { const due = s.dues.get(customerId); if (due === undefined) no('NOT_FOUND', { what: 'customer ' + customerId }); if (paise > due && !advance) no('MORE_THAN_DUE', { duePaise: due }); return { customerId, paise, way }; }); }
  /** Dues written down without goods, such as an opening balance. */
  addDue({ id, customerId, paise }) { return this.#write('CREDIT', { id, customerId, paise }, () => ({ customerId, paise }), true); }

  /* Limits of the records */
  /** Days whose records are known to be incomplete. */
  markGap({ id, from, to }) { return this.#write('GAP', { id, from, to }, () => ({ from, to }), true); }
  /** Called by the part that syncs, when there is one: { lastSuccessAt, offline, devices: [{ id, name, lastSeenAt }] } */
  noteSync(v) { return this.#o.store.putSync(this.#o.shopId, v); }

  /** Everything, for Tara and the reports. The adapter gives this away read-only. */
  snapshot() { return this.#next(async () => { await this.#signedIn(); const s = await this.#load(); if (!s.shop) no('NO_SHOP'); const { clock, device, store, shopId } = this.#o; return snapshot(s, { now: clock(), sync: await store.sync(shopId), device }); }); }

  /** For the app's own screens: work(state, entries, person) reads and must not change anything. */
  look(work) { return this.#next(async () => { const person = await this.#signedIn(), s = await this.#load(); return work(s, this.#entries, person); }); }

  /* Other phones. The transport and the login check of the sender do not exist yet; they belong to the server. */
  entries() { return this.#next(async () => { await this.#signedIn(true); await this.#load(); return structuredClone(this.#entries); }); }
  /** Adds entries of other phones. A repeat changes nothing. A bad one, or one that talks about something unknown here, is named and left out. */
  merge(entries) {
    return this.#next(async () => {
      await this.#signedIn(); const { shopId, store } = this.#o;
      for (let i = 0; i < 20; i++) {
        const s = await this.#load(), out = { added: 0, repeated: 0, refused: [] }, refuse = (e, code) => { out.refused.push({ id: e?.id ?? null, code }); }; let add = []; const ids = new Map(s.byId);
        for (const e of structuredClone(entries)) {
          const bad = problem(e, shopId); if (bad) { refuse(e, bad); continue; }
          const old = ids.get(e.id); if (old) { if (canonical(old) === canonical(e)) out.repeated++; else refuse(e, 'ID_REUSED'); continue; }
          if (e.type === 'SHOP' && [...ids.values()].some(x => x.type === 'SHOP')) { refuse(e, 'SHOP_EXISTS'); continue; }
          if (['SHOP', 'RENAME', 'CANCEL', 'CREDIT', 'GAP'].includes(e.type) && e.by.role !== 'owner') { refuse(e, 'NOT_ALLOWED'); continue; }
          if (e.type === 'LINK') { const why = this.#linkProblem(e, [...ids.values()].filter(x => x.type === 'LINK').map(x => x.link)); if (why) { refuse(e, why); continue; } }
          ids.set(e.id, e); add.push(e);
        }
        for (let again = true; again;) { const after = project([...this.#entries, ...add]); again = false; add = add.filter(e => { const lost = unknownIn(e, after); if (lost) { refuse(e, 'WAITS_FOR_ANOTHER_ENTRY'); again = true; } return !lost; }); }
        if (!add.length) return out;
        if (!s.shop && !add.some(e => e.type === 'SHOP')) no('NO_SHOP');
        try { await store.append(shopId, add, this.#entries.length); } catch (x) { if (x.code === 'CHANGED') continue; throw x; }
        await this.#load(); return { ...out, added: add.length };
      }
      no('BUSY');
    });
  }

  /* Barcode links ----------------------------------------------------------- */
  #linkProblem(e, all) {
    const r = this.#o.linkRules; if (!r) return 'NO_LINK_RULES'; const bad = r.eventProblem(e.link, this.#o.shopId); if (bad) return bad;
    if (e.by.role === 'owner') return null;
    // a confirmed link may be taken off or replaced by the owner only
    const over = all.filter(x => e.link.parents.includes(x.eventId) && x.type === 'LINK' && x.verificationStatus === 'confirmed');
    return e.link.type === 'UNLINK' || over.some(x => !r.sameItem(x, e.link)) ? 'NOT_ALLOWED' : null;
  }
  /** The `store` that the scanner's ScanSession asks for (docs/HANDOFF.md). Every link event is kept; two phones that disagree leave a conflict for the owner. */
  linkStore() {
    const links = async (shopId, test) => { if (shopId !== this.#o.shopId) no('OTHER_SHOP'); return this.#next(async () => { await this.#signedIn(); return structuredClone((await this.#load()).links.filter(test)); }); };
    return Object.freeze({
      eventsFor: (shopId, key) => links(shopId, e => e.key === key),
      eventsOfProduct: (shopId, productId) => links(shopId, e => e.productId === productId),
      product: async (shopId, productId) => { if (shopId !== this.#o.shopId) no('OTHER_SHOP'); return this.#next(async () => { await this.#signedIn(); const p = (await this.#load()).products.get(productId); return p ? { productId, name: p.name, brand: p.brand ?? null, variant: null, packSize: p.packSize ?? null, packUnit: p.packUnit ?? null, active: p.active !== false } : null; }); },
      append: async (link, { expectHeads = null } = {}) => {
        const r = this.#o.linkRules ?? no('NO_LINK_RULES'), bad = r.eventProblem(link, this.#o.shopId); if (bad) no(bad);
        try {
          return (await this.#write('LINK', { id: 'link:' + link.eventId, link }, (s, id, at, by) => {
            const same = s.links.filter(e => e.key === link.key), heads = r.mappingView(same).heads;
            if (expectHeads && !r.sameHeads(heads, expectHeads)) no('MAPPING_CHANGED');
            if ((link.type === 'UNLINK' || link.verificationStatus === 'confirmed') && !r.sameHeads(heads, [...link.parents].sort())) no('MAPPING_CHANGED'); // the person has not seen the link as it is now
            if (link.type === 'LINK' && !s.products.has(link.productId)) no('UNKNOWN_PRODUCT');
            const why = this.#linkProblem({ link, by }, same); if (why) no(why); return { link };
          })).repeated ? 'duplicate' : 'add';
        } catch (e) { if (e.code === 'ID_REUSED') e.code = 'EVENT_ID_REUSED'; throw e; }
      }
    });
  }
}
