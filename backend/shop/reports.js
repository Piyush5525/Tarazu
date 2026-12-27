// Weekly and monthly reports as plain data. Every number comes from figures.js
// and forecast/outlook.js, the same places Tara asks.
import { bookOf, dataState, expiring, figures, lastDayOf, outstanding, stockOf, sum, waste } from "./figures.js";
import { addDays, daysBetween, period } from "./time.js";

export const DEAD_DAYS = 30, SLOW_COVER = 60, EXCESS_COVER = 45;
/** Sales by day, for the trend. A day without records is marked, not zero. */
export function trend(view, range) {
  const book = bookOf(view), out = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push({ day: d, missing: book.missing.has(d) || !book.first || d < book.first, netPaise: figures(view, { from: d, to: d, until: range.until }).netPaise });
  return out;
}
/** Best and worst, separately by packets, by money and by gross profit. Weights never mix with packets. */
export function movers(view, range, n = 5, only = null) {
  const f = figures(view, range, only), book = bookOf(view), pcs = f.items.filter((x) => book.products.get(x.productId).unit === "pc").map((x) => ({ ...x, units: x.sold - x.returned }));
  const by = (key, dir = -1) => (a, b) => dir * (a[key] - b[key]) || (a.productId < b.productId ? -1 : 1);
  const soldIds = new Set(f.items.filter((x) => x.sold > 0).map((x) => x.productId));
  // Slow: on the shelf now and known before the period began, so a new item is not called slow.
  const slow = view.products.filter((p) => (!only || only.has(p.id)) && p.unit === "pc" && (!p.since || p.since < range.from) && (stockOf(view, p.id)?.usable ?? 0) > 0).map((p) => { const x = f.items.find((i) => i.productId === p.id); return { productId: p.id, sold: x?.sold ?? 0, units: x ? x.sold - x.returned : 0, netPaise: x?.netPaise ?? 0 }; });
  return { byUnits: [...pcs].sort(by("units")).slice(0, n), byMoney: [...f.items].sort(by("netPaise")).slice(0, n), byProfit: f.profit ? f.items.filter((x) => x.profitPaise != null).sort(by("profitPaise")).slice(0, n) : null, noCost: f.profit?.withoutCost ?? null,
    // Slow means it did sell, a little. Goods without any sale are named apart.
    slowUnits: slow.filter((x) => x.sold > 0).sort(by("units", 1)).slice(0, n), slowMoney: slow.filter((x) => x.sold > 0).sort(by("netPaise", 1)).slice(0, n), noSale: slow.filter((x) => !x.sold).map((x) => x.productId), loose: f.items.filter((x) => !pcs.some((q) => q.productId === x.productId)).map((x) => ({ productId: x.productId, qty: x.sold - x.returned, netPaise: x.netPaise })), sold: soldIds.size };
}
/** Could this product be sold on each day of the range? Goods past their date or
 *  kept aside do not count as something to sell. Days without records are unknown. */
function shelfDays(view, outlook, id, range) {
  const book = bookOf(view), h = outlook.history(id), s = stockOf(view, id), at = new Map(h.days.map((d, i) => [d, i])), mine = view.batches.filter((b) => b.productId === id && b.qty > 0), n = { ok: 0, empty: 0, past: 0, unknown: 0 };
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    const today = d === book.today, i = at.get(d), left = today ? s.onHand : h.left[i];
    if (left == null || book.missing.has(d) || (!today && i === undefined)) { n.unknown++; continue; }
    const barred = mine.filter((b) => ["quarantined", "damaged"].includes(b.status) || (b.date && lastDayOf(b.date) < d)).reduce((t, b) => t + b.qty, 0);
    n[left <= 0 ? "empty" : left - barred <= 0 ? "past" : "ok"]++;
  }
  return n;
}
/** No sale in the range, and why. `unsold`: it could be sold on at least 7 of 10
 *  days and nobody bought it. The others had no sale either, but that says nothing:
 *  new in the shop, shelf empty, only goods past their date, or records unclear.
 *  Nothing here is waste. Waste is only what someone wrote off. */
export function unsold(view, outlook, range, only = null) {
  if (!view.viewer.can.inventory || !view.viewer.can.sales) return null;
  const book = bookOf(view), sold = new Set(figures(view, range, only).items.filter((x) => x.sold > 0).map((x) => x.productId)), last = new Map(), binned = waste(view, range).rows, out = { unsold: [], new: [], empty: [], past: [], unclear: [], sold: [...sold] };
  for (const f of book.facts) if (f.type === "sale") for (const l of f.lines) last.set(l.productId, f.day);
  const length = daysBetween(range.from, range.to) + 1;
  for (const p of view.products) {
    if (sold.has(p.id) || (only && !only.has(p.id))) continue;
    const s = stockOf(view, p.id), h = outlook.history(p.id);
    if (s.usable === null || s.disputed || !h.first) { out.unclear.push(p.id); continue; }
    if (h.first > range.from && h.first > book.first) { out.new.push(p.id); continue; }
    const n = shelfDays(view, outlook, p.id, range), seen = last.get(p.id) ?? null;
    if (n.ok >= length * 0.7) out.unsold.push({ productId: p.id, qty: s.usable, past: s.expired + s.pastBestBefore, writtenOff: sum(binned.filter((r) => r.productId === p.id), "qty"), lastSold: seen, days: daysBetween(seen ?? h.first, book.today) });
    else out[n.ok + n.unknown >= length * 0.7 ? "unclear" : n.past > n.empty ? "past" : "empty"].push(p.id);
  }
  out.unsold.sort((a, b) => b.days - a.days || (a.productId < b.productId ? -1 : 1));
  return out;
}
/** The same list for the monthly report: the last 30 days. */
export const deadStock = (view, outlook) => unsold(view, outlook, period("last" + DEAD_DAYS, view.observedAt, bookOf(view).clock))?.unsold ?? null;
/** Evenings on which the shelf was empty. Days without records are left out. */
export const emptyDays = (view, outlook, range, only = null) => view.products.flatMap((p) => { if (only && !only.has(p.id)) return []; const h = outlook.history(p.id), days = h.days.filter((d, i) => h.state[i] === 2 && d >= range.from && d <= range.to).length; return days ? [{ productId: p.id, days }] : []; });
export function shelf(view) {
  if (!view.viewer.can.inventory) return null;
  const rows = view.products.map((p) => ({ ...stockOf(view, p.id), low: p.lowStock ?? null }));
  return { out: rows.filter((s) => s.usable === 0), low: rows.filter((s) => s.usable > 0 && s.low !== null && s.usable <= s.low).sort((a, b) => a.usable / a.low - b.usable / b.low), unknown: rows.filter((s) => s.usable === null), all: rows };
}
export function warnings(view, range) {
  const d = dataState(view), out = [], f = figures(view, range), p = f.profit;
  if (view.shop.practice) out.push({ code: "PRACTICE" });
  if (d.lateDevices.length) out.push({ code: "LATE_DEVICES", names: d.lateDevices });
  if (d.offline) out.push({ code: "OFFLINE", lastSyncAt: d.lastSyncAt });
  if (f.missingDays.length) out.push({ code: "MISSING_DAYS", days: f.missingDays });
  if (f.startsBeforeRecords) out.push({ code: "RECORDS_START", day: bookOf(view).first });
  if (p && !p.complete) out.push({ code: "COST_UNKNOWN", products: p.withoutCost, netPaise: p.unknownNetPaise });
  if (d.clash) out.push({ code: "CLASH", count: d.clash });
  if (d.future) out.push({ code: "FUTURE", count: d.future });
  if (view.viewer.can.inventory) { const u = expiring(view, 0).undated; if (u.length) out.push({ code: "NO_DATE", products: [...new Set(u.map((x) => x.productId))] }); }
  return out;
}
/** kind: "week" | "month"; which: "this" | "last" */
export function report(view, outlook, kind, which = "this") {
  const book = bookOf(view), range = period(which + (kind === "week" ? "Week" : "Month"), view.observedAt, book.clock), can = view.viewer.can;
  if (!can.sales) return { ok: false, why: "NOT_ALLOWED" };
  const out = { ok: true, schema: "tarazu.report/1", kind, which, shop: view.shop, range, now: figures(view, range), before: figures(view, range.compare), movers: movers(view, range), shelf: shelf(view), dues: outstanding(view), warnings: warnings(view, range), state: dataState(view) };
  if (can.inventory) {
    const e = expiring(view, 30), within = (n) => e.soon.filter((r) => r.lastDay <= addDays(book.today, n));
    out.expiry = { 7: within(7), 15: within(15), 30: e.soon, past: e.past, undated: e.undated };
    out.orders = outlook.orders();
  }
  if (kind === "month") {
    out.trend = trend(view, range);
    if (can.inventory) {
      out.dead = deadStock(view, outlook);
      out.waste = waste(view, range);
      out.excess = view.products.flatMap((p) => { const l = outlook.daysLeft(p.id), e = l.ok ? l.perDay * EXCESS_COVER : 0; return l.ok && l.days !== null && l.days > EXCESS_COVER ? [{ productId: p.id, usable: l.usable, days: l.days, extra: Math.floor(l.usable - e) }] : []; });
      out.stockouts = emptyDays(view, outlook, range);
      const risk = e30(out.expiry);
      out.expiryCost = can.costs ? { knownPaise: sum(risk.filter((r) => r.valuePaise != null), "valuePaise"), withoutCost: risk.filter((r) => r.valuePaise == null).length } : null;
      out.demand = view.products.map((p) => ({ productId: p.id, 7: outlook.demand(p.id, 7), 15: outlook.demand(p.id, 15), 30: outlook.demand(p.id, 30) }));
    }
  }
  return out;
}
const e30 = (x) => x[30];
