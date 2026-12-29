/* What the page uses: opens the ledger, fills the screens, saves, and asks Tara and the reports.
   There is no real login yet. Who is signed in, and the Owner / Helper switch in More, are for testing only. */
import { Ledger } from './ledger.mjs';
import { BrowserStore } from './store.mjs';
import { toScreen } from './screen.mjs';
import { BookSync } from './sync.mjs';
import { eventProblem, identify, mappingView, rightsOf, sameHeads, sameItem } from './scanner-rules.js';

const SHOP = 'shop-1', get = k => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
const device = { id: get('tz-device') ?? crypto.randomUUID(), name: 'This device' }; put('tz-device', device.id);
let person = null; const ledger = new Ledger({ shopId: SHOP, store: new BrowserStore(), session: async () => person, device, linkRules: { eventProblem, mappingView, sameHeads, sameItem } });

/* Tara and the reports count in a worker. It gets the read-only adapter and nothing else. */
let worker, calls = 0; const waiting = new Map();
function call(what, value) {
  if (!worker) { worker = new Worker('tara/brain.js'); worker.onmessage = ({ data: d }) => { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w?.no(Error(d.error)) : w?.ok(d.result); }; worker.onerror = () => { for (const w of waiting.values()) w.no(Error('worker')); waiting.clear(); worker = null; }; if (what !== 'setup') call('setup', { shopId: SHOP, person, device }).catch(() => { }); }
  return new Promise((ok, no) => { waiting.set(++calls, { ok, no }); worker.postMessage({ id: calls, what, value }); });
}
const other = typeof BroadcastChannel === 'function' ? new BroadcastChannel('tarazu-ledger') : null, code = c => { if (!c) return; const i = identify({ text: c }); if (!i.ok || !i.gtin14) throw Object.assign(Error(), { code: 'BAD_BARCODE' }); return { key: i.key, rawBarcode: c }; };
const date = (exp, kind) => exp ? { kind, exact: exp.length === 7 ? 'month' : 'day', value: exp } : null, rs = p => '₹' + (p / 100).toLocaleString('en-IN');

/* The copy on the shop computer. New entries from there reach the screens the same way as those of another window. */
const heard = { others: () => { }, sync: () => { } }, sync = new BookSync({ ledger, device: { id: device.id, name: `${/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'Phone' : 'Computer'} ${device.id.slice(0, 4)}` }, onNew: async () => { other?.postMessage(1); await heard.others(); }, onState: () => heard.sync() });

const UNNAMED = 'Demo Store'; // what the book is called until somebody writes the shop's name

const Book = {
  name: '', role: 'owner', can: rightsOf('owner'),
  /** Opens the shop book on this device, or starts an empty one. */
  async open(id, shopName) {
    person = { id: id || 'owner', role: 'owner' };
    if (!await ledger.look(s => s.shop)) await sync.now(); // a new browser first asks the shop computer for the book
    if (!await ledger.look(s => s.shop)) { await ledger.begin({ id: 'begin', name: shopName || 'My shop', practice: true }).catch(e => { if (e.code !== 'SHOP_EXISTS') throw e; }); navigator.storage?.persist?.().catch(() => { }); }
    else if (shopName && shopName !== UNNAMED && await ledger.look(s => s.shop.name) === UNNAMED) await ledger.rename({ name: shopName }); // the first login asked for no name
    await this.as(get('tz-role') === 'helper' ? 'helper' : 'owner');
  },
  /** The test switch. Every right is checked again from here on, also by Tara. */
  async as(role) { person = { id: person.id, role }; this.role = role; this.can = rightsOf(role); put('tz-role', role); await call('setup', { shopId: SHOP, person, device }); await this.refresh(); sync.start(); sync.now(); },
  async refresh() { await ledger.look((s, entries) => { this.name = s.shop.name; Shop.fill(toScreen(s, entries, { costs: this.can.costs && this.can.profit, mappingView })); }); },
  close() { sync.stop(); person = null; Shop.fill({ products: [], batches: [], bills: new Map(), back: new Map(), people: [], entries: [], imports: [], removed: [], codes: new Map() }); return call('setup', { shopId: SHOP, person, device }).catch(() => { }); },
  onOther(run) { heard.others = run; if (other) other.onmessage = run; },
  sync, deviceId: device.id, onSync(run) { heard.sync = run; },

  /** The scanner's session on this shop's ledger, with the rights of who is signed in (Tarazu/docs/HANDOFF.md). */
  scan({ ScanSession, catalogue }, onWithdraw) { const links = ledger.linkStore(); return new ScanSession({ shopId: SHOP, store: { ...links, append: (...a) => Book.saved(links.append(...a)) }, catalogue, person: person.id, deviceId: device.id, mayCorrect: this.role === 'owner', onWithdraw }); },
  newId: () => crypto.randomUUID(),
  async saved(work) { const r = await work; await this.refresh().catch(() => { }); other?.postMessage(1); sync.now(); return r; },
  sell: ({ id, cart, mode, who, newCustomer }) => { const total = cart.reduce((s, c) => s + c.qty * c.price, 0), way = { Cash: 'cash', UPI: 'upi' }[mode]; return Book.saved(ledger.sell({ id, lines: cart.map(c => ({ productId: c.pid, qty: c.qty, amountPaise: c.qty * c.price, pricePaise: c.price })), ...(mode === 'Udhaar' ? { payments: [], creditPaise: total, customerId: who || null, newCustomer: who ? null : newCustomer } : way ? { payments: [{ way, paise: total }] } : {}) })); },
  /** rows: { pid | name, cat, code } + qty, mrp, price, cost (for one, null = not known), exp, kind: 'expiry' | 'best_before', none: no date on the pack, lot */
  receive: (id, rows) => Book.saved((async () => ledger.receiveAll({ id, rows: rows.map(r => ({ ...(r.pid ? { productId: r.pid } : { product: { name: r.name, category: r.cat || 'Other', unit: 'pc', lowStock: 5 } }), ...(r.code && { barcode: code(r.code) }), qty: r.qty, costPaise: r.cost == null ? null : r.cost * r.qty, pricePaise: r.price, mrpPaise: r.mrp || null, date: date(r.exp, r.kind), noDateOnPack: !!r.none, lot: r.lot || null })) }))()),
  giveBack: a => Book.saved(ledger.giveBack(a)), cancel: (id, targetId) => Book.saved(ledger.cancel({ id, targetId })), repay: a => Book.saved(ledger.repay(a)),
  writeOff: a => Book.saved(ledger.writeOff(a)), count: a => Book.saved(ledger.count(a)), product: a => Book.saved(ledger.saveProduct(a)), rename: name => Book.saved(ledger.rename({ name })),
  goods: rows => rows.reduce((s, r) => s + (r.n === r.left ? r.leftPaise : Math.round(r.leftPaise * r.n / r.left)), 0),

  ask: text => call('ask', { text }), choose: option => call('choose', { option }), forget: () => call('forget').catch(() => { }), report: (kind, which) => call('report', { kind, which }), csv: (kind, which) => call('csv', { kind, which }),
  /** A plain sentence for every way a save can be refused. */
  say(e) {
    const d = e?.detail ?? {}, name = Shop.product(d.productId)?.name;
    return { NOT_ENOUGH_STOCK: `Only ${d.available} ${name ? `of ${name} ` : ''}left`, NOT_ALLOWED: 'Only the owner can do this', NOT_SIGNED_IN: 'Please log in again', STORAGE_FAILED: 'Not saved: this browser could not write to its storage. Please try again', MORE_THAN_DUE: `Only ${rs(d.duePaise)} is due`, REFUND_TOO_HIGH: `Only ${rs(d.atMostPaise)} was paid for this. Take the rest off the udhaar`, CREDIT_CUT_TOO_HIGH: `Only ${rs(d.atMostPaise)} of this bill is on udhaar`, REFUND_DOES_NOT_MATCH: `The goods are worth ${rs(d.goodsPaise)}`, MORE_THAN_SOLD: 'More than what is left on this bill', DATE_HAS_PASSED: 'This date has passed', BARCODE_TAKEN: 'This barcode belongs to another product', BAD_BARCODE: 'Check the barcode', GOODS_ALREADY_GONE: 'Some of these goods are already sold', ALREADY_CANCELLED: 'This was already cancelled', COUNT_ALL_BATCHES: 'Write a number for every batch', BUSY: 'Another window is saving. Please try again', ID_REUSED: 'This was already saved. Please check before saving again' }[e?.code] ?? 'Not saved. Please check the values and try again';
  }
};
window.Book = Book;
const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s); // the screens start once the book is there
