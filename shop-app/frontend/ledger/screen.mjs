/* From the ledger to what the screens show (Shop.S in shop.js). It only reads.
   Without the right to see costs, no cost leaves this file. */
const FROM = 19800000, time = at => { const t = new Date(at + FROM).toISOString(); return { day: t.slice(0, 10), time: t.slice(11, 16) }; };
const NAME = { cash: 'Cash', upi: 'UPI', unknown: 'Not recorded' }, MODES = ['Cash', 'UPI', 'Udhaar', 'Not recorded'];
const parts = (money, credit) => { const o = {}; for (const p of money) o[NAME[p.way]] = (o[NAME[p.way]] ?? 0) + p.paise; if (credit) o.Udhaar = credit; return o; };
const push = (m, k, v) => m.has(k) ? m.get(k).push(v) : m.set(k, [v]);

export function toScreen(s, entries, { costs, mappingView }) {
  const cost = c => costs ? c : null, by = e => e.by.role === 'owner' ? 'Owner' : 'Helper', people = new Map([...s.customers.values()].map(c => [c.id, { id: c.id, name: c.name, due: s.dues.get(c.id), since: null }]));
  // barcodes: a code that two phones linked differently belongs to no product until somebody settles it
  const links = new Map(), codes = new Map(), codeOf = new Map(); for (const l of s.links) push(links, l.key, l);
  for (const [key, l] of links) { const v = mappingView(l); if (v.status !== 'active' || !key.startsWith('gtin:')) continue; codes.set(key.slice(5), v.link.productId); if (!codeOf.has(v.link.productId)) codeOf.set(v.link.productId, v.link.rawBarcode); }
  const latest = new Map(); for (const b of s.batches.values()) if (b.pricePaise !== null && !(latest.get(b.productId)?.at > b.at)) latest.set(b.productId, b);
  const products = [...s.products.values()].map(p => ({ id: p.id, name: p.name, cat: p.category ?? 'Other', price: latest.get(p.id)?.pricePaise ?? p.pricePaise ?? 0, min: p.lowStock ?? null, code: codeOf.get(p.id) ?? '', leadDays: p.leadDays ?? null, caseSize: p.caseSize ?? null })), P = new Map(products.map(p => [p.id, p]));
  const batches = [...s.batches.values()].map(b => ({ id: b.id, pid: b.productId, lot: b.lot ?? '', mrp: b.mrpPaise, price: b.pricePaise ?? P.get(b.productId).price, cost: b.costPaise === null || b.qty < 1 ? null : cost(b.costPaise / b.qty), exp: b.date?.value ?? null, kind: b.date?.kind ?? null, none: b.noDateOnPack, qty: b.qty, at: time(b.at).day }));
  const line = (l, sum) => { const p = P.get(l.productId); return { pid: p.id, name: p.name, cat: p.cat, qty: l.qty, sum, cost: l.costPaise === null ? null : cost(l.costPaise / l.qty), costSum: l.costPaise === null ? null : cost(l.costPaise) }; };
  const bills = new Map(), back = new Map(), stockIn = [], imports = new Map(); let no = 1000;
  for (const e of entries) {
    const t = time(e.at);
    if (e.type === 'SALE') {
      const p = parts(e.payments, e.creditPaise), sale = s.sales.get(e.id), rows = [];
      for (const l of sale?.lines ?? []) { const r = rows.find(r => r.row === l.row); if (r) { r.qty += l.qty; r.left += l.left; r.leftPaise += l.leftPaise; } else rows.push({ row: l.row, pid: l.productId, name: P.get(l.productId).name, qty: l.qty, left: l.left, leftPaise: l.leftPaise }); }
      push(bills, t.day, { id: e.id, no: ++no, ...t, ms: e.at, by: by(e), mode: Object.keys(p).join(' + ') || 'Not recorded', parts: p, who: e.customerId, credit: sale ? sale.credit - sale.cut : 0, rows, lines: e.lines.map(l => { const x = line(l, l.amountPaise - l.discountPaise); return { ...x, price: x.sum / x.qty }; }), ...(s.cancelled.has(e.id) && { reversed: true }) });
    } else if (e.type === 'RETURN' && !s.cancelled.has(e.id) && !s.cancelled.has(e.saleId)) push(back, t.day, { id: e.id, ...t, saleId: e.saleId, parts: parts(e.refunds, e.creditCutPaise), lines: e.lines.map(l => ({ ...line(l, l.amountPaise), restocked: l.restocked })) });
    else if (e.type === 'STOCK_IN' && !s.cancelled.has(e.id)) {
      const print = /^xl:([^:]+)/.exec(e.id)?.[1]; if (print && !imports.has(print)) imports.set(print, { print, ...t });
      stockIn.unshift({ id: e.id, ...t, name: P.get(e.productId).name, pid: e.productId, batch: e.id, qty: e.qty, price: e.pricePaise ?? P.get(e.productId).price, exp: e.date?.value ?? null, by: by(e) });
    }
  }
  for (const l of [...bills.values(), ...back.values()]) l.sort((a, b) => a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
  // since when somebody owes: the last time the balance rose above zero
  const run = new Map(), owe = (id, n, at) => { const was = run.get(id) ?? 0, now = was + n; run.set(id, now); if (was <= 0 && now > 0) people.get(id).since = time(at).day; };
  for (const e of s.list) { if (s.cancelled.has(e.id) || s.cancelled.has(e.saleId)) continue; if (e.type === 'SALE' && e.creditPaise) owe(e.customerId, e.creditPaise, e.at); else if (e.type === 'CREDIT') owe(e.customerId, e.paise, e.at); else if (e.type === 'REPAYMENT') owe(e.customerId, -e.paise, e.at); else if (e.type === 'RETURN' && e.creditCutPaise) owe(s.sales.get(e.saleId)?.customerId, -e.creditCutPaise, e.at); }
  return { products, batches, bills: new Map([...bills].sort(([a], [b]) => a < b ? -1 : 1)), back, people: [...people.values()], imports: [...imports.values()], entries: stockIn, removed: [], codes, costs, no };
}
export { MODES };
