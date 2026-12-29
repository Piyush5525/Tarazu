/* The shop ledger's rules. Pure: no storage, no screen, no clock.
   Entries are only ever added. What the shop has now is worked out from them.
   Money: whole paise. Quantities: whole units. Times: ms since 1970. null: not known, never 0. */
export class LedgerError extends Error {
  constructor(code, detail) { super(code); this.name = 'LedgerError'; this.code = code; if (detail) this.detail = detail; }
}
export const ZONE = 'Asia/Kolkata'; // the shop's day ends at midnight in India
export const dayOf = ms => new Date(ms + 19800000).toISOString().slice(0, 10);
const isInt = Number.isSafeInteger, whole = n => isInt(n) && n >= 0, more = n => isInt(n) && n > 0;
const text = v => typeof v === 'string' && v.length > 0 && v.length <= 200;
const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const cost = n => n === null || whole(n);
export const WAYS = ['cash', 'upi', 'unknown'], WHY = ['expired', 'damaged', 'lost', 'other'];
export const canonical = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
export const lastDay = d => !d ? null : d.exact === 'day' ? d.value : new Date(Date.UTC(+d.value.slice(0, 4), +d.value.slice(5), 0)).toISOString().slice(0, 10);
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

/* Product facts. leadDays and caseSize are typed in by the owner; null means not known. */
const orNull = f => v => v === null || f(v);
export const PRODUCT = {
  name: text, nameHi: orNull(text), brand: orNull(text), category: orNull(text), unitLabel: orNull(text), aliases: v => Array.isArray(v) && v.every(text),
  unit: v => ['pc', 'g', 'ml'].includes(v), packSize: orNull(v => typeof v === 'number' && v > 0), packUnit: orNull(v => ['g', 'kg', 'ml', 'l', 'pc'].includes(v)),
  since: isDay, lowStock: orNull(whole), leadDays: orNull(whole), reviewDays: orNull(more), caseSize: orNull(more), minOrder: orNull(more), shelfLifeDays: orNull(more), pricePaise: orNull(more), active: v => typeof v === 'boolean'
};
const goodDate = d => d === null || !!d && ['expiry', 'best_before'].includes(d.kind) && (d.exact === 'day' ? isDay(d.value) : d.exact === 'month' && isDay(d.value + '-01'));
const money = l => Array.isArray(l) && l.every(p => WAYS.includes(p?.way) && more(p.paise));

/* One check per kind of entry. It runs on what is typed here and on what comes from another phone. */
const SHAPE = {
  SHOP: e => text(e.name) && typeof e.practice === 'boolean',
  RENAME: e => text(e.name), // the shop's name
  PRODUCT: e => text(e.productId) && !!e.set && Object.entries(e.set).every(([k, v]) => Object.hasOwn(PRODUCT, k) && PRODUCT[k](v)),
  CUSTOMER: e => text(e.customerId) && text(e.name),
  STOCK_IN: e => text(e.productId) && more(e.qty) && cost(e.costPaise) && goodDate(e.date) && typeof e.noDateOnPack === 'boolean' && !(e.date && e.noDateOnPack) && orNull(more)(e.mrpPaise) && orNull(more)(e.pricePaise) && orNull(text)(e.lot),
  SALE: e => Array.isArray(e.lines) && e.lines.length > 0 && e.lines.every(l => text(l?.productId) && text(l.batchId) && more(l.qty) && whole(l.row) && whole(l.amountPaise) && whole(l.discountPaise) && l.discountPaise <= l.amountPaise && cost(l.costPaise)) && money(e.payments) && whole(e.creditPaise) && (e.customerId === null ? e.creditPaise === 0 : text(e.customerId)) && sum(e.payments, p => p.paise) + e.creditPaise === sum(e.lines, l => l.amountPaise - l.discountPaise),
  RETURN: e => text(e.saleId) && Array.isArray(e.lines) && e.lines.length > 0 && e.lines.every(l => whole(l?.line) && text(l.productId) && text(l.batchId) && more(l.qty) && whole(l.amountPaise) && cost(l.costPaise) && typeof l.restocked === 'boolean') && money(e.refunds) && whole(e.creditCutPaise) && sum(e.refunds, p => p.paise) + e.creditCutPaise === sum(e.lines, l => l.amountPaise),
  REPAYMENT: e => text(e.customerId) && more(e.paise) && WAYS.includes(e.way),
  CREDIT: e => text(e.customerId) && more(e.paise),
  WRITE_OFF: e => text(e.productId) && text(e.batchId) && more(e.qty) && WHY.includes(e.why) && cost(e.costPaise),
  COUNT: e => text(e.productId) && Array.isArray(e.changes) && e.changes.every(c => text(c?.batchId) && isInt(c.qty) && c.qty !== 0 && cost(c.costPaise)),
  DOUBT: e => text(e.productId),
  CANCEL: e => text(e.targetId),
  GAP: e => isDay(e.from) && isDay(e.to) && e.from <= e.to,
  LINK: e => !!e.link && text(e.link.eventId) && e.id === 'link:' + e.link.eventId && e.link.shopId === e.shopId
};
export const CANCELS = ['SALE', 'RETURN', 'REPAYMENT', 'CREDIT', 'STOCK_IN', 'WRITE_OFF', 'COUNT'];
/** null when fine. */
export function problem(e, shopId) {
  if (!e || typeof e !== 'object' || e.v !== 1 || !Object.hasOwn(SHAPE, e.type)) return 'UNKNOWN_ENTRY';
  if (e.shopId !== shopId) return 'OTHER_SHOP';
  if (!text(e.id) || !whole(e.at) || !text(e.deviceId) || !more(e.n) || !text(e.by?.id) || !['owner', 'helper'].includes(e.by.role)) return 'BAD_ENTRY';
  try { return SHAPE[e.type](e) ? null : 'BAD_ENTRY'; } catch { return 'BAD_ENTRY'; }
}

/** Everything the shop is now. The same entries give the same answer in any order of arrival. */
export function project(entries) {
  const list = [...entries].sort((a, b) => a.at - b.at || (a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : a.n - b.n));
  const s = { shop: null, products: new Map(), customers: new Map(), batches: new Map(), sales: new Map(), dues: new Map(), doubt: new Set(), gaps: [], links: [], byId: new Map(entries.map(e => [e.id, e])), cancelled: new Set(), list };
  for (const e of list) if (e.type === 'CANCEL') s.cancelled.add(e.targetId);
  const off = e => s.cancelled.has(e.id) || e.type === 'RETURN' && s.cancelled.has(e.saleId);
  // first what things are, then what happened to them: a phone with a wrong clock may send them out of order
  for (const e of list) {
    if (e.type === 'SHOP') s.shop ??= { id: e.shopId, name: e.name, practice: e.practice };
    else if (e.type === 'PRODUCT') s.products.set(e.productId, { ...s.products.get(e.productId), id: e.productId, ...e.set });
    else if (e.type === 'CUSTOMER') { s.customers.set(e.customerId, { id: e.customerId, name: e.name }); s.dues.set(e.customerId, 0); }
    else if (e.type === 'STOCK_IN' && !off(e)) s.batches.set(e.id, { id: e.id, productId: e.productId, at: e.at, got: e.qty, gotCost: e.costPaise, qty: e.qty, costPaise: e.costPaise, date: e.date, noDateOnPack: e.noDateOnPack, mrpPaise: e.mrpPaise, pricePaise: e.pricePaise, lot: e.lot });
    else if (e.type === 'SALE' && !off(e)) s.sales.set(e.id, { id: e.id, at: e.at, customerId: e.customerId, paid: sum(e.payments, p => p.paise), credit: e.creditPaise, refunded: 0, cut: 0, lines: e.lines.map(l => ({ ...l, left: l.qty, leftPaise: l.amountPaise - l.discountPaise, leftCost: l.costPaise })) });
    else if (e.type === 'GAP') s.gaps.push({ from: e.from, to: e.to });
    else if (e.type === 'LINK') s.links.push(e.link);
  }
  if (s.shop) for (const e of list) if (e.type === 'RENAME') s.shop.name = e.name;
  const move = (id, qty, paise) => { const b = s.batches.get(id); if (!b) return; b.qty += qty; if (b.costPaise !== null) b.costPaise = paise === null ? null : b.costPaise + paise; };
  const owe = (id, paise) => s.dues.set(id, (s.dues.get(id) ?? 0) + paise), minus = n => n === null ? null : -n;
  for (const e of list) {
    if (off(e)) continue;
    if (e.type === 'SALE') { for (const l of e.lines) move(l.batchId, -l.qty, minus(l.costPaise)); if (e.creditPaise) owe(e.customerId, e.creditPaise); }
    else if (e.type === 'RETURN') {
      const sale = s.sales.get(e.saleId); if (!sale) continue;
      for (const r of e.lines) { const l = sale.lines[r.line]; if (l) { l.left -= r.qty; l.leftPaise -= r.amountPaise; if (l.leftCost !== null) l.leftCost -= r.costPaise ?? 0; } if (r.restocked) move(r.batchId, r.qty, r.costPaise); }
      sale.refunded += sum(e.refunds, p => p.paise); sale.cut += e.creditCutPaise; if (e.creditCutPaise) owe(sale.customerId, -e.creditCutPaise);
    }
    else if (e.type === 'REPAYMENT') owe(e.customerId, -e.paise);
    else if (e.type === 'CREDIT') owe(e.customerId, e.paise);
    else if (e.type === 'WRITE_OFF') move(e.batchId, -e.qty, minus(e.costPaise));
    else if (e.type === 'COUNT') { for (const c of e.changes) move(c.batchId, c.qty, c.qty < 0 ? minus(c.costPaise) : c.costPaise); s.doubt.delete(e.productId); }
    else if (e.type === 'DOUBT') s.doubt.add(e.productId);
  }
  return s;
}
/** What an entry talks about, so that nothing is saved about goods or bills this phone does not know. */
export function unknownIn(e, s) {
  const goods = e.type === 'SALE' || e.type === 'RETURN' ? e.lines : e.type === 'COUNT' ? e.changes.map(c => ({ ...c, productId: e.productId })) : e.type === 'WRITE_OFF' ? [e] : [];
  for (const g of goods) { const b = s.byId.get(g.batchId); if (b?.type !== 'STOCK_IN' || b.productId !== g.productId) return 'batch ' + g.batchId; }
  if (['STOCK_IN', 'COUNT', 'DOUBT'].includes(e.type) && !s.products.has(e.productId)) return 'product ' + e.productId;
  if (e.type === 'PRODUCT') { const p = s.products.get(e.productId); if (!p?.name || !p.unit) return 'name or unit of product ' + e.productId; }
  if (e.customerId && !s.customers.has(e.customerId)) return 'customer ' + e.customerId;
  if (e.type === 'RETURN') { const x = s.byId.get(e.saleId); if (x?.type !== 'SALE' || e.lines.some(l => x.lines[l.line]?.batchId !== l.batchId) || e.creditCutPaise && !x.customerId) return 'sale ' + e.saleId; }
  if (e.type === 'CANCEL' && !CANCELS.includes(s.byId.get(e.targetId)?.type)) return 'entry ' + e.targetId;
  return null;
}

/* Taking goods from batches ------------------------------------------------ */
const part = (total, n, of) => total === null ? null : n === of ? total : Math.round(total * n / of); // the last one takes what is left, so nothing is lost by rounding
/** ask: [{ productId, qty, amountPaise, discountPaise, pricePaise?, batchId? }] -> one line per batch, with that batch's own cost */
export function takeForSale(s, ask, today) {
  const left = new Map([...s.batches].map(([id, b]) => [id, { ...b }])), out = [];
  ask.forEach((a, row) => {
    const p = s.products.get(a.productId); if (!p) throw new LedgerError('UNKNOWN_PRODUCT', { productId: a.productId });
    const discount = a.discountPaise ?? 0; if (!more(a.qty) || !whole(a.amountPaise) || !whole(discount) || discount > a.amountPaise) throw new LedgerError('BAD_ENTRY');
    const from = [...left.values()].filter(b => b.productId === a.productId && b.qty > 0 && !(b.date && lastDay(b.date) < today) && (a.pricePaise == null || b.pricePaise === a.pricePaise) && (a.batchId == null || b.id === a.batchId))
      .sort((x, y) => { const p = lastDay(x.date) ?? '9999', q = lastDay(y.date) ?? '9999'; return p < q ? -1 : p > q ? 1 : x.at - y.at || (x.id < y.id ? -1 : 1); });
    const have = sum(from, b => b.qty); if (have < a.qty) throw new LedgerError('NOT_ENOUGH_STOCK', { productId: a.productId, available: have });
    let done = 0; const net = a.amountPaise - discount, upTo = (paise, n) => Math.floor(paise * n / a.qty);
    for (const b of from) {
      const n = Math.min(b.qty, a.qty - done); if (!n) break;
      const c = part(b.costPaise, n, b.qty), pay = upTo(net, done + n) - upTo(net, done), less = upTo(discount, done + n) - upTo(discount, done);
      out.push({ row, productId: a.productId, batchId: b.id, qty: n, amountPaise: pay + less, discountPaise: less, costPaise: c }); done += n; b.qty -= n; if (c !== null) b.costPaise -= c;
    }
  });
  return out;
}
/** ask: [{ productId, row?, qty, restocked }] */
export function takeForReturn(sale, ask) {
  const lines = sale.lines.map((l, line) => ({ ...l, line })), out = [];
  for (const a of ask) {
    if (!more(a.qty) || typeof a.restocked !== 'boolean') throw new LedgerError('BAD_ENTRY');
    const of = lines.filter(l => l.productId === a.productId && l.left > 0 && (a.row == null || l.row === a.row)), have = sum(of, l => l.left);
    if (have < a.qty) throw new LedgerError('MORE_THAN_SOLD', { productId: a.productId, available: have });
    if (new Set(of.map(l => l.row)).size > 1) throw new LedgerError('SAY_WHICH_LINE', { rows: [...new Set(of.map(l => l.row))] }); // the same goods at two prices
    let need = a.qty;
    for (const l of of) {
      const n = Math.min(need, l.left); if (!n) break; const amountPaise = part(l.leftPaise, n, l.left), c = part(l.leftCost, n, l.left);
      out.push({ line: l.line, productId: l.productId, batchId: l.batchId, qty: n, amountPaise, costPaise: c, restocked: a.restocked }); need -= n; l.left -= n; l.leftPaise -= amountPaise; if (c !== null) l.leftCost -= c;
    }
  }
  return out;
}
export function takeForCount(b, counted) {
  const qty = counted - b.qty; if (b.costPaise === null) return { batchId: b.id, qty, costPaise: null };
  return { batchId: b.id, qty, costPaise: qty < 0 ? b.qty > 0 ? part(b.costPaise, -qty, b.qty) : 0 : Math.round(b.gotCost * qty / b.got) };
}
export const takeForWriteOff = (b, n) => part(b.costPaise, n, b.qty);

/* What Tara and the reports read: tarazu.shop-read/1 ------------------------ */
const without = (o, test) => Object.fromEntries(Object.entries(o).filter(([, v]) => !test(v)));
export function snapshot(s, { now, sync, device }) {
  const facts = [];
  for (const e of s.list) {
    const f = { id: e.id, at: e.at, deviceId: e.deviceId };
    if (e.type === 'SALE') facts.push({ ...f, type: 'sale', ...(e.customerId && { customerId: e.customerId }), lines: e.lines.map(({ productId, qty, amountPaise, discountPaise, costPaise }) => ({ productId, qty, amountPaise, discountPaise, costPaise })), payments: e.payments, creditPaise: e.creditPaise });
    else if (e.type === 'RETURN') facts.push({ ...f, type: 'return', saleId: e.saleId, lines: e.lines.map(({ productId, qty, amountPaise, costPaise, restocked }) => ({ productId, qty, amountPaise, costPaise, restocked })), refunds: e.refunds, creditCutPaise: e.creditCutPaise });
    else if (e.type === 'REPAYMENT') facts.push({ ...f, type: 'repayment', customerId: e.customerId, paise: e.paise, way: e.way });
    else if (e.type === 'CREDIT') facts.push({ ...f, type: 'credit', customerId: e.customerId, paise: e.paise });
    else if (e.type === 'STOCK_IN') facts.push({ ...f, type: 'receipt', productId: e.productId, qty: e.qty, costPaise: e.costPaise, batchId: e.id });
    else if (e.type === 'WRITE_OFF') facts.push({ ...f, type: 'adjust', productId: e.productId, qty: -e.qty, why: e.why, costPaise: e.costPaise });
    else if (e.type === 'COUNT') e.changes.forEach((c, i) => facts.push({ ...f, id: e.id + ':' + i, type: 'adjust', productId: e.productId, qty: c.qty, why: 'count', costPaise: c.costPaise }));
    else if (e.type === 'CANCEL') { const t = s.byId.get(e.targetId); if (t?.type === 'COUNT') t.changes.forEach((_, i) => facts.push({ ...f, id: e.id + ':' + i, type: 'cancel', targetId: t.id + ':' + i })); else facts.push({ ...f, type: 'cancel', targetId: e.targetId }); }
  }
  const all = [...s.batches.values()];
  return structuredClone({
    schema: 'tarazu.shop-read/1', shop: { ...s.shop, zone: ZONE, dayStartMinutes: 0 }, observedAt: now,
    sync: { lastSuccessAt: sync?.lastSuccessAt ?? null, offline: !!sync?.offline, devices: [{ ...device, lastSeenAt: now }, ...(sync?.devices ?? []).filter(d => d.id !== device.id)], gaps: s.gaps },
    // an empty field is left out; delivery days and carton size stay null, so that "not known" is said
    products: [...s.products.values()].map(({ active, pricePaise, leadDays = null, caseSize = null, ...p }) => ({ ...without(p, v => v === null), leadDays, caseSize })),
    batches: all.filter(b => b.qty > 0).map(b => ({ id: b.id, productId: b.productId, qty: b.qty, status: 'available', costPaise: b.costPaise === null ? null : Math.max(0, b.costPaise), date: b.date, noDateOnPack: b.noDateOnPack, ...(b.mrpPaise !== null && { mrpPaise: b.mrpPaise }) })),
    // never stocked, in doubt, or sold twice by two phones: the count is not known
    stock: [...s.products.keys()].map(productId => { const own = all.filter(b => b.productId === productId), odd = s.doubt.has(productId) || own.some(b => b.qty < 0); return { productId, onHand: odd || !own.length ? null : sum(own, b => b.qty), reserved: 0, incoming: 0, disputed: odd }; }),
    facts, dues: [...s.customers.values()].map(c => ({ customerId: c.id, name: c.name, paise: s.dues.get(c.id) }))
  });
}
