// Every figure Tara says and every figure in a report comes from this file.
// Whole paise and whole base units only. Unknown stays unknown, never zero.
import { addDays, dayOf, daysBetween, monthEnd } from "./time.js";

const books = new WeakMap();
/** Counts each fact once by its id. Two equal-looking sales with different ids are two sales. */
export function bookOf(view) {
  let b = books.get(view);
  if (b) return b;
  const clock = { zone: view.shop.zone, dayStartMinutes: view.shop.dayStartMinutes }, seen = new Map(), clash = new Set(), gone = new Set();
  for (const f of view.facts) {
    const before = seen.get(f.id);
    if (before) { if (JSON.stringify(before) !== JSON.stringify(f)) clash.add(f.id); }
    else seen.set(f.id, f);
  }
  for (const f of seen.values()) if (f.type === "cancel") gone.add(f.targetId);
  // A cancelled entry counts as if it never happened, and so do its returns.
  const facts = [...seen.values()].filter((f) => f.type !== "cancel" && !gone.has(f.id) && !(f.type === "return" && gone.has(f.saleId)) && f.at <= view.observedAt)
    .map((f) => ({ ...f, day: dayOf(f.at, clock) })).sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1));
  const today = dayOf(view.observedAt, clock);
  b = { clock, facts, today, clash: [...clash], future: view.facts.filter((f) => f.at > view.observedAt).length, products: new Map(view.products.map((p) => [p.id, p])), first: facts[0]?.day ?? null,
    missing: new Set(view.sync.gaps.flatMap((g) => { const d = []; for (let x = g.from; x <= g.to && d.length < 1000; x = addDays(x, 1)) d.push(x); return d; })) };
  books.set(view, b);
  return b;
}
const inside = (f, r) => f.day >= r.from && f.day <= r.to && (r.until == null || f.at <= r.until);
const way = () => ({ receivedPaise: 0, refundedPaise: 0, netPaise: 0 });

/** range: { from, to, until|null }. only: a Set of product ids, or null for the whole shop. */
export function figures(view, range, only = null) {
  const book = bookOf(view), can = view.viewer.can, items = new Map();
  const o = { range, bills: 0, grossPaise: 0, discountPaise: 0, returnsPaise: 0, netPaise: 0, cash: way(), upi: way(), unknownWay: way(), creditSalesPaise: 0, creditGivenPaise: 0, repaidPaise: 0, repaidCashPaise: 0, repaidUpiPaise: 0, refundedPaise: 0, creditCutPaise: 0, returnCount: 0 };
  const box = (w) => (w === "cash" ? o.cash : w === "upi" ? o.upi : o.unknownWay);
  const item = (id) => { let x = items.get(id); if (!x) items.set(id, (x = { productId: id, sold: 0, returned: 0, grossPaise: 0, discountPaise: 0, returnsPaise: 0, netPaise: 0, knownNetPaise: 0, costPaise: 0, unknownNetPaise: 0, lastSold: null })); return x; };
  let whole = true;
  for (const f of book.facts) {
    if (!inside(f, range)) continue;
    if (f.type === "sale") {
      const lines = only ? f.lines.filter((l) => only.has(l.productId)) : f.lines;
      if (!lines.length) continue;
      o.bills++;
      if (lines.length !== f.lines.length) whole = false; // a mixed bill's payment belongs to no single item
      for (const l of lines) {
        const x = item(l.productId), d = l.discountPaise ?? 0;
        x.sold += l.qty; x.grossPaise += l.amountPaise; x.discountPaise += d; x.lastSold = f.day;
        if (l.costPaise == null) x.unknownNetPaise += l.amountPaise - d; else { x.knownNetPaise += l.amountPaise - d; x.costPaise += l.costPaise; }
      }
      for (const p of f.payments ?? []) box(p.way).receivedPaise += p.paise;
      o.creditSalesPaise += f.creditPaise ?? 0;
    } else if (f.type === "return") {
      const lines = only ? f.lines.filter((l) => only.has(l.productId)) : f.lines;
      if (!lines.length) continue;
      o.returnCount++;
      if (lines.length !== f.lines.length) whole = false;
      for (const l of lines) {
        const x = item(l.productId);
        x.returned += l.qty; x.returnsPaise += l.amountPaise;
        // Goods that cannot be sold again keep their cost: that money is gone.
        if (l.costPaise == null) x.unknownNetPaise -= l.amountPaise; else { x.knownNetPaise -= l.amountPaise; if (l.restocked) x.costPaise -= l.costPaise; }
      }
      for (const p of f.refunds ?? []) { box(p.way).refundedPaise += p.paise; o.refundedPaise += p.paise; }
      o.creditCutPaise += f.creditCutPaise ?? 0;
    } else if (only) continue;
    else if (f.type === "repayment") { o.repaidPaise += f.paise; if (f.way === "cash") o.repaidCashPaise += f.paise; if (f.way === "upi") o.repaidUpiPaise += f.paise; box(f.way).receivedPaise += f.paise; }
    else if (f.type === "credit") o.creditGivenPaise += f.paise;
  }
  for (const w of [o.cash, o.upi, o.unknownWay]) w.netPaise = w.receivedPaise - w.refundedPaise;
  for (const x of items.values()) {
    x.netPaise = x.grossPaise - x.discountPaise - x.returnsPaise;
    o.grossPaise += x.grossPaise; o.discountPaise += x.discountPaise; o.returnsPaise += x.returnsPaise;
  }
  o.netPaise = o.grossPaise - o.discountPaise - o.returnsPaise;
  o.receivedPaise = o.cash.receivedPaise + o.upi.receivedPaise + o.unknownWay.receivedPaise;
  if (only && !whole) for (const k of ["cash", "upi", "unknownWay", "creditSalesPaise", "receivedPaise", "refundedPaise", "creditCutPaise"]) o[k] = null; // cannot be split fairly
  o.items = [...items.values()];
  o.profit = null;
  if (can.costs && can.profit) {
    const known = sum(o.items, "knownNetPaise"), cost = sum(o.items, "costPaise"), unknown = o.items.filter((x) => x.unknownNetPaise !== 0);
    o.profit = { complete: !unknown.length, costPaise: cost, knownNetPaise: known, unknownNetPaise: sum(unknown, "unknownNetPaise"), grossProfitPaise: o.items.some((x) => x.knownNetPaise || x.costPaise) ? known - cost : unknown.length ? null : 0, withoutCost: unknown.map((x) => x.productId) };
    for (const x of o.items) x.profitPaise = x.unknownNetPaise !== 0 ? null : x.knownNetPaise - x.costPaise;
  } else for (const x of o.items) { delete x.costPaise; delete x.knownNetPaise; delete x.unknownNetPaise; }
  if (!can.money) { delete o.cash; delete o.upi; delete o.unknownWay; delete o.receivedPaise; }
  // Which days of the range are not fully known?
  o.missingDays = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) if (book.missing.has(d)) o.missingDays.push(d);
  o.startsBeforeRecords = book.first === null || range.from < book.first;
  return o;
}
export const sum = (list, key) => list.reduce((s, x) => s + x[key], 0);

/** What named customers bought, returns taken off. Most bills carry no name, so the
 *  number of those goes along: a name that is not on the bill cannot be counted. */
export function purchases(view, range, only = null) {
  if (!view.viewer.can.balances || !view.viewer.can.sales) return null;
  const facts = bookOf(view).facts, buyer = new Map(facts.filter((f) => f.type === "sale" && f.customerId).map((f) => [f.id, f.customerId])), people = new Map();
  const person = (id) => { let x = people.get(id); if (!x) people.set(id, (x = { customerId: id, bills: 0, netPaise: 0, items: new Map() })); return x; };
  let unnamed = 0;
  for (const f of facts) {
    if (!["sale", "return"].includes(f.type) || !inside(f, range)) continue;
    const lines = only ? f.lines.filter((l) => only.has(l.productId)) : f.lines, who = f.type === "sale" ? f.customerId : buyer.get(f.saleId);
    if (!lines.length) continue;
    if (!who) { if (f.type === "sale") unnamed++; continue; }
    const p = person(who), sign = f.type === "sale" ? 1 : -1;
    if (sign > 0) p.bills++;
    for (const l of lines) {
      const paise = sign * (l.amountPaise - (sign > 0 ? l.discountPaise ?? 0 : 0)), x = p.items.get(l.productId) ?? { productId: l.productId, sold: 0, returned: 0, netPaise: 0 };
      if (sign > 0) x.sold += l.qty; else x.returned += l.qty;
      x.netPaise += paise; p.netPaise += paise; p.items.set(l.productId, x);
    }
  }
  return { unnamed, people: [...people.values()].map((p) => ({ ...p, items: [...p.items.values()] })).sort((a, b) => b.netPaise - a.netPaise || (a.customerId < b.customerId ? -1 : 1)) };
}
/** What one customer paid back. */
export function repaidBy(view, range, customerId) {
  const rows = view.viewer.can.balances && view.viewer.can.money ? bookOf(view).facts.filter((f) => f.type === "repayment" && f.customerId === customerId && inside(f, range)) : [];
  return { paise: sum(rows, "paise"), rows: rows.map((f) => ({ day: f.day, paise: f.paise })) };
}

/** What customers owe now. An advance is not subtracted from what others owe. */
export function outstanding(view) {
  if (!view.viewer.can.balances) return null;
  const owe = view.dues.filter((d) => d.paise > 0).sort((a, b) => b.paise - a.paise);
  return { totalPaise: sum(owe, "paise"), customers: owe.length, advancePaise: -sum(view.dues.filter((d) => d.paise < 0), "paise"), list: owe };
}

export const lastDayOf = (date) => (date ? (date.exact === "month" ? monthEnd(date.value + "-01") : date.value) : null);
/** usable: can be sold today. A missing date is reported, never taken as safe. */
export function stockOf(view, productId) {
  if (!view.viewer.can.inventory) return null;
  const s = view.stock.find((x) => x.productId === productId), today = bookOf(view).today;
  if (!s || s.onHand === null) return { productId, onHand: null, usable: null };
  const batches = view.batches.filter((b) => b.productId === productId && b.qty > 0), held = (b) => b.status === "quarantined" || b.status === "damaged";
  const past = batches.filter((b) => !held(b) && b.date && lastDayOf(b.date) < today);
  const expired = sum(past.filter((b) => b.date.kind === "expiry"), "qty"), pastBestBefore = sum(past.filter((b) => b.date.kind === "best_before"), "qty"), quarantined = sum(batches.filter(held), "qty");
  return { productId, onHand: s.onHand, reserved: s.reserved ?? 0, quarantined, expired, pastBestBefore, usable: Math.max(0, s.onHand - (s.reserved ?? 0) - quarantined - expired - pastBestBefore), incoming: s.incoming ?? 0, disputed: !!s.disputed,
    noDate: sum(batches.filter((b) => !b.date && !b.noDateOnPack), "qty") };
}
/** Batches whose last day falls within `days` from today, soonest first. */
export function expiring(view, days) {
  if (!view.viewer.can.inventory) return null;
  const today = bookOf(view).today, to = addDays(today, days), rows = view.batches.filter((b) => b.qty > 0 && b.date).map((b) => ({ batchId: b.id, productId: b.productId, qty: b.qty, kind: b.date.kind, exact: b.date.exact, shown: b.date.value, lastDay: lastDayOf(b.date), status: b.status ?? "available", valuePaise: view.viewer.can.costs ? b.costPaise ?? null : undefined }));
  return { to, soon: rows.filter((r) => r.lastDay >= today && r.lastDay <= to).sort((a, b) => (a.lastDay < b.lastDay ? -1 : a.lastDay > b.lastDay ? 1 : a.productId < b.productId ? -1 : 1)), past: rows.filter((r) => r.lastDay < today), undated: view.batches.filter((b) => b.qty > 0 && !b.date && !b.noDateOnPack).map((b) => ({ productId: b.productId, qty: b.qty })) };
}
/** Goods written off, by reason. Value only where the cost is written down. */
export function waste(view, range) {
  if (!view.viewer.can.inventory) return null;
  const costs = view.viewer.can.costs, rows = bookOf(view).facts.filter((f) => f.type === "adjust" && f.qty < 0 && ["expired", "damaged", "lost"].includes(f.why) && inside(f, range));
  return { entries: rows.length, rows: rows.map((f) => ({ day: f.day, productId: f.productId, qty: -f.qty, why: f.why, costPaise: costs ? f.costPaise ?? null : undefined })), knownCostPaise: costs ? rows.reduce((s, f) => s + (f.costPaise ?? 0), 0) : null, withoutCost: costs ? rows.filter((f) => f.costPaise == null).length : null };
}
/** One entry per day up to yesterday: units sold, and whether the day can be trusted. */
export function history(view, productId) {
  const book = bookOf(view), p = book.products.get(productId), s = view.stock.find((x) => x.productId === productId);
  const units = new Map(), promo = new Set(), moved = new Map();
  let first = p.since ?? null;
  for (const f of book.facts) {
    const add = (m, q) => m.set(f.day, (m.get(f.day) ?? 0) + q);
    if (f.type === "receipt" || f.type === "adjust") { if (f.productId === productId) { add(moved, f.qty); if (f.type === "receipt" && !p.since && (!first || f.day < first)) first = f.day; } }
    else for (const l of f.lines ?? []) if (l.productId === productId) {
      if (f.type === "sale") { add(units, l.qty); add(moved, -l.qty); if (l.discountPaise) promo.add(f.day); if (!p.since && (!first || f.day < first)) first = f.day; }
      else if (l.restocked) add(moved, l.qty);
    }
  }
  const out = { first, units: [], state: [], promo: [], days: [], left: [] };
  if (!first) return out;
  if (book.first > first) first = out.first = book.first;
  // Walk back from today's count to see on which evenings the shelf was empty.
  const close = new Map(), known = s && s.onHand !== null;
  let level = known ? s.onHand - (moved.get(book.today) ?? 0) : null;
  for (let d = addDays(book.today, -1); d >= first; d = addDays(d, -1)) { close.set(d, level); if (known) level -= moved.get(d) ?? 0; }
  for (let d = first; d < book.today; d = addDays(d, 1)) {
    const gone = book.missing.has(d);
    out.days.push(d); out.units.push(gone ? 0 : units.get(d) ?? 0); out.state.push(gone ? 0 : known && close.get(d) <= 0 ? 2 : 1); out.promo.push(promo.has(d) ? 1 : 0); out.left.push(known ? close.get(d) : null);
  }
  return out;
}
/** What every answer must say about its own limits. */
export function dataState(view) {
  const book = bookOf(view), late = view.sync.devices.filter((d) => !d.lastSeenAt || view.observedAt - d.lastSeenAt > 2 * 3600000);
  return { observedAt: view.observedAt, lastSyncAt: view.sync.lastSuccessAt ?? null, offline: !!view.sync.offline, lateDevices: late.map((d) => d.name), missingDays: [...book.missing].sort(), clash: book.clash.length, future: book.future };
}
export { daysBetween };
