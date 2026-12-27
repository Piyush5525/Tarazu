import assert from "node:assert/strict";
import test from "node:test";
import { SCHEMA, ShopReader, restrict, validateSnapshot } from "../backend/shop/contract.js";
import { bookOf, dataState, expiring, figures, history, outstanding, stockOf, waste } from "../backend/shop/figures.js";
import { PracticeAdapter, checkShop, exampleShop, practiceShop } from "../backend/shop/practice.js";
import { between, dayOf, period, startOf } from "../backend/shop/time.js";
import { Outlook } from "../backend/forecast/outlook.js";
import { reorder } from "../backend/forecast/reorder.js";
import { deadStock, report } from "../backend/shop/reports.js";

const NOW = Date.parse("2026-12-25T19:30:00+05:30"), owner = { id: "o", role: "owner" }, IST = { zone: "Asia/Kolkata", dayStartMinutes: 0 };
const range = (v, p) => period(p, v.observedAt, bookOf(v).clock);
let n = 0;
const goods = [{ id: "a", name: "A", unit: "pc" }, { id: "b", name: "B", unit: "pc" }];
const snap = (facts, more = {}) => ({ schema: SCHEMA, shop: { id: "t", name: "T", ...IST, practice: true }, observedAt: NOW, sync: { lastSuccessAt: NOW, devices: [], gaps: [] }, products: goods, batches: [], stock: [], dues: [], facts, ...more });
const at = (s) => Date.parse(s + "+05:30");
const sale = (when, paise, way = "cash", more = {}) => ({ id: "s" + ++n, type: "sale", at: at(when), lines: [{ productId: "a", qty: 1, amountPaise: paise, costPaise: 500 }], payments: way === "credit" ? [] : [{ way, paise }], creditPaise: way === "credit" ? paise : 0, ...more });

/** Independent oracle: plain loops over the raw facts. Shares no code with figures.js. */
function oracle(s, fromDay, toDay, until = s.observedAt) {
  const day = (ms) => new Date(ms + 330 * 60000).toISOString().slice(0, 10), once = {}, off = {};
  for (const f of s.facts) once[f.id] = f;
  for (const id in once) if (once[id].type === "cancel") off[once[id].targetId] = 1;
  const r = { gross: 0, discount: 0, returns: 0, cashIn: 0, cashOut: 0, upiIn: 0, upiOut: 0, credit: 0, knownNet: 0, cost: 0 };
  for (const id in once) {
    const f = once[id];
    if (off[id] || off[f.saleId] || f.at > until || day(f.at) < fromDay || day(f.at) > toDay) continue;
    if (f.type === "sale") {
      for (const l of f.lines) { r.gross += l.amountPaise; r.discount += l.discountPaise || 0; if (typeof l.costPaise === "number") { r.knownNet += l.amountPaise - (l.discountPaise || 0); r.cost += l.costPaise; } }
      for (const p of f.payments) p.way === "cash" ? (r.cashIn += p.paise) : (r.upiIn += p.paise);
      r.credit += f.creditPaise || 0;
    }
    if (f.type === "return") {
      for (const l of f.lines) { r.returns += l.amountPaise; if (typeof l.costPaise === "number") { r.knownNet -= l.amountPaise; if (l.restocked) r.cost -= l.costPaise; } }
      for (const p of f.refunds) p.way === "cash" ? (r.cashOut += p.paise) : (r.upiOut += p.paise);
    }
    if (f.type === "repayment") f.way === "cash" ? (r.cashIn += f.paise) : (r.upiIn += f.paise);
  }
  return r;
}
const same = (f, o) => assert.deepEqual({ gross: f.grossPaise, discount: f.discountPaise, returns: f.returnsPaise, cashIn: f.cash.receivedPaise, cashOut: f.cash.refundedPaise, upiIn: f.upi.receivedPaise, upiOut: f.upi.refundedPaise, credit: f.creditSalesPaise, knownNet: f.profit.knownNetPaise, cost: f.profit.costPaise }, o);

test("the worked example, exactly as asked", () => {
  const v = restrict(exampleShop(NOW), owner), f = figures(v, range(v, "today"));
  assert.equal(stockOf(v, "namkeen").usable, 42);
  assert.deepEqual([f.grossPaise, f.returnsPaise, f.netPaise], [18000, 2000, 16000]);
  assert.deepEqual(f.cash, { receivedPaise: 9000, refundedPaise: 2000, netPaise: 7000 });
  assert.equal(f.upi.netPaise, 6000);
  assert.equal(outstanding(v).totalPaise, 3000);
  assert.equal(f.profit.costPaise, 9600);
  assert.equal(f.profit.grossProfitPaise, 6400);
  assert.equal(f.repaidPaise, 1000); // not a sale
});
test("paper-check shop: week and month added up by hand", () => {
  const v = restrict(checkShop(), owner), w = range(v, "thisWeek"), m = range(v, "thisMonth");
  assert.deepEqual([w.from, w.to, w.compare.from, w.compare.to], ["2026-12-21", "2026-12-24", "2026-12-14", "2026-12-17"]);
  const a = figures(v, w), b = figures(v, w.compare), c = figures(v, m), d = figures(v, m.compare);
  assert.deepEqual([a.grossPaise, a.discountPaise, a.returnsPaise, a.netPaise, b.netPaise], [47000, 1000, 3000, 43000, 19000]);
  assert.deepEqual([a.profit.grossProfitPaise, a.profit.unknownNetPaise, a.profit.complete], [9000, 12000, false]);
  assert.deepEqual([c.grossPaise, c.netPaise, d.netPaise, c.profit.grossProfitPaise], [117000, 113000, 44000, 31000]);
  assert.deepEqual(["soap", "tea", "mixture"].map((p) => stockOf(v, p).usable), [15, 12, 7]);
});
test("a busy shop agrees with the independent oracle for every period", () => {
  for (const s of [practiceShop(NOW), practiceShop(NOW, { id: "x", seed: 5, size: 0.4, days: 70 })]) {
    assert.deepEqual(validateSnapshot(s), []);
    const v = restrict(s, owner);
    for (const p of ["today", "yesterday", "thisWeek", "lastWeek", "last7", "last30", "thisMonth", "lastMonth"]) {
      const r = range(v, p);
      same(figures(v, r), oracle(s, r.from, r.to));
      same(figures(v, r.compare), oracle(s, r.compare.from, r.compare.to, r.compare.until ?? undefined));
    }
    // the shelf: everything that came in, minus everything that went out
    for (const x of s.stock) {
      let left = 0;
      for (const f of s.facts) { if ((f.type === "receipt" || f.type === "adjust") && f.productId === x.productId) left += f.qty; for (const l of f.lines ?? []) if (l.productId === x.productId) left += f.type === "sale" ? -l.qty : l.restocked ? l.qty : 0; }
      assert.equal(x.onHand, left, x.productId);
    }
  }
});
test("money goes back the way it really went back", () => {
  const s = sale("2026-12-25T10:00", 5000, "upi"), t = sale("2026-12-25T10:05", 4000, "cash");
  const back = (id, x, way) => ({ id, type: "return", at: at("2026-12-25T12:00"), saleId: x.id, lines: [{ productId: "a", qty: 1, amountPaise: x.lines[0].amountPaise, costPaise: 500, restocked: true }], refunds: [{ way, paise: x.lines[0].amountPaise }] });
  const v = restrict(snap([s, t, back("r1", s, "cash"), back("r2", t, "upi")]), owner), f = figures(v, range(v, "today"));
  assert.deepEqual([f.cash.netPaise, f.upi.netPaise, f.netPaise], [4000 - 5000, 5000 - 4000, 0]);
});
test("same entry twice counts once; two equal sales are two", () => {
  const a = sale("2026-12-25T10:00", 2000), b = { ...a, id: "other" };
  const v = restrict(snap([a, structuredClone(a), b]), owner);
  assert.equal(figures(v, range(v, "today")).grossPaise, 4000);
  const w = restrict(snap([a, { ...a, lines: [{ ...a.lines[0], qty: 2 }] }]), owner);
  assert.equal(dataState(w).clash, 1);
});
test("cancelled the same day: as if it never happened", () => {
  const a = sale("2026-12-25T10:00", 2000), b = sale("2026-12-25T11:00", 3000, "upi");
  const v = restrict(snap([a, b, { id: "c", type: "cancel", at: at("2026-12-25T12:00"), targetId: a.id }]), owner), f = figures(v, range(v, "today"));
  assert.deepEqual([f.grossPaise, f.cash.receivedPaise, f.upi.receivedPaise, f.bills], [3000, 0, 3000, 1]);
});
test("midnight, and a business day that starts at 4", () => {
  const facts = [sale("2026-12-24T23:59", 100), sale("2026-12-25T00:01", 200), sale("2026-12-25T03:59", 400), sale("2026-12-25T04:00", 800)];
  const v = restrict(snap(facts), owner);
  assert.deepEqual(["yesterday", "today"].map((p) => figures(v, range(v, p)).grossPaise), [100, 1400]);
  const s = snap(facts); s.shop.dayStartMinutes = 240;
  const w = restrict(s, owner);
  assert.deepEqual(["yesterday", "today"].map((p) => figures(w, range(w, p)).grossPaise), [700, 800]);
  const ny = { zone: "America/New_York", dayStartMinutes: 0 }; // summer time ends here
  assert.equal(dayOf(startOf("2026-11-01", ny), ny), "2026-11-01");
  assert.equal(startOf("2026-11-02", ny) - startOf("2026-11-01", ny), 25 * 3600000);
});
test("a running period is compared with the same part of the one before", () => {
  const p = period("today", NOW, IST);
  assert.equal(p.compare.until, NOW - 86400000);
  const m = period("thisMonth", at("2026-03-31T12:00"), IST);
  assert.deepEqual([m.compare.from, m.compare.to, m.compare.until], ["2026-02-01", "2026-02-28", null]);
  assert.deepEqual(between("2026-12-01", "2026-12-10", NOW, IST).compare, { from: "2026-11-21", to: "2026-11-30", until: null });
});
test("unknown cost stays unknown", () => {
  const a = sale("2026-12-25T10:00", 2000); a.lines[0].costPaise = null;
  const v = restrict(snap([a]), owner), f = figures(v, range(v, "today"));
  assert.equal(f.profit.grossProfitPaise, null);
  assert.equal(f.profit.unknownNetPaise, 2000);
});
test("goods that came back broken: money back, cost stays", () => {
  const a = sale("2026-12-25T10:00", 2000);
  const v = restrict(snap([a, { id: "r", type: "return", at: at("2026-12-25T11:00"), saleId: a.id, lines: [{ productId: "a", qty: 1, amountPaise: 2000, costPaise: 500, restocked: false }], refunds: [{ way: "cash", paise: 2000 }] }]), owner);
  assert.equal(figures(v, range(v, "today")).profit.grossProfitPaise, -500);
});
test("one item of a mixed bill: its payment is not guessed", () => {
  const v = restrict(snap([{ id: "m", type: "sale", at: at("2026-12-25T10:00"), lines: [{ productId: "a", qty: 1, amountPaise: 1000 }, { productId: "b", qty: 1, amountPaise: 500 }], payments: [{ way: "cash", paise: 1500 }] }]), owner);
  const f = figures(v, range(v, "today"), new Set(["a"]));
  assert.deepEqual([f.netPaise, f.cash], [1000, null]);
});
test("a helper's view does not contain what they may not see", () => {
  const v = restrict(practiceShop(NOW), { id: "h", role: "helper" });
  assert.ok(!/costPaise/.test(JSON.stringify(v)));
  assert.equal(figures(v, range(v, "today")).profit, null);
  assert.ok(!/"(cost|profit|knownCost|value)[A-Za-z]*":(?!null|false)/.test(JSON.stringify(report(v, new Outlook(v, null), "month"))));
  const w = restrict(practiceShop(NOW), { id: "h", role: "helper", changes: { balances: false } });
  assert.equal(outstanding(w), null);
  assert.equal(w.dues.length, 0);
  // asking for profit without the right to see costs gives neither
  assert.equal(figures(restrict(practiceShop(NOW), { id: "h", role: "helper", changes: { profit: true } }), range(v, "today")).profit, null);
});
test("the reader refuses the wrong shop, unknown people and broken data", async () => {
  const s = exampleShop(NOW), as = (viewer, read) => new ShopReader({ viewer: async () => viewer, read: async () => read });
  assert.equal((await as(null, s).open("example")).code, "NOT_ALLOWED");
  assert.equal((await as(owner, s).open("other")).code, "WRONG_SHOP");
  const bad = structuredClone(s); bad.facts.find((f) => f.type === "sale").payments[0].paise += 1;
  assert.equal((await as(owner, bad).open("example")).code, "BAD_DATA");
  for (const spoil of [(x) => (x.facts[1].lines[0].amountPaise = 10.5), (x) => (x.facts[0].productId = "ghost"), (x) => (x.shop.zone = "Mars/Base"), (x) => (x.schema = "2")]) { const c = structuredClone(s); spoil(c); assert.ok(validateSnapshot(c).length); }
});
test("two shops with the same product names stay apart", async () => {
  const a = new PracticeAdapter({ now: () => NOW }), r = new ShopReader(a), x = (await r.open("practice")).view, y = (await r.open("second")).view;
  assert.equal(x.products[0].name, y.products[0].name);
  assert.notEqual(figures(x, range(x, "today")).netPaise, figures(y, range(y, "today")).netPaise);
});
test("dates: month stays month, best-before is not expiry, no date is not safe", () => {
  const b = (id, qty, date) => ({ id, productId: "a", qty, date });
  const v = restrict(snap([], { stock: [{ productId: "a", onHand: 26, reserved: 1 }], batches: [b("1", 2, { kind: "expiry", exact: "day", value: "2026-12-24" }), b("2", 3, { kind: "best_before", exact: "month", value: "2026-11" }), b("3", 4, { kind: "expiry", exact: "month", value: "2026-12" }), b("4", 5, null), { ...b("5", 6, null), status: "quarantined" }, b("6", 6, { kind: "expiry", exact: "day", value: "2026-12-25" })] }), owner);
  assert.deepEqual({ ...stockOf(v, "a") }, { productId: "a", onHand: 26, reserved: 1, quarantined: 6, expired: 2, pastBestBefore: 3, usable: 14, incoming: 0, disputed: false, noDate: 11 });
  const e = expiring(v, 7);
  assert.deepEqual(e.soon.map((x) => [x.batchId, x.lastDay, x.shown]), [["6", "2026-12-25", "2026-12-25"], ["3", "2026-12-31", "2026-12"]]);
  assert.equal(e.undated.length, 2);
});
test("missing days and empty shelves are marked, not counted as no demand", () => {
  const f = [{ id: "i", type: "receipt", at: at("2026-12-18T08:00"), productId: "a", qty: 3 }, sale("2026-12-19T10:00", 100), sale("2026-12-20T10:00", 100), sale("2026-12-21T10:00", 100)];
  const v = restrict(snap(f, { stock: [{ productId: "a", onHand: 0 }], sync: { lastSuccessAt: null, devices: [], gaps: [{ from: "2026-12-20", to: "2026-12-20" }] } }), owner), h = history(v, "a");
  assert.deepEqual(h.state, [1, 1, 0, 2, 2, 2, 2]);
  assert.deepEqual(figures(v, range(v, "thisWeek")).missingDays, []);
  assert.deepEqual(figures(v, range(v, "last7")).missingDays, ["2026-12-20"]);
});
test("orders: the example sentence, cartons, dates and unknown delivery time", () => {
  const e = (units, high) => () => ({ ok: true, units, high, low: 0 }), today = "2026-12-25", rules = { leadDays: 2, reviewDays: 5 };
  const r = reorder({ today, estimate: e(30, 35), stock: { usable: 12, incoming: 3 }, rules });
  assert.deepEqual([r.expected, r.reserve, r.usable, r.incoming, r.order], [30, 5, 12, 3, 20]);
  assert.equal(reorder({ today, estimate: e(30, 35), stock: { usable: 12, incoming: 3 }, rules: { ...rules, caseSize: 24 } }).order, 24);
  assert.equal(reorder({ today, estimate: e(5, 6), stock: { usable: 100 }, rules }).order, 0); // never negative
  assert.equal(reorder({ today, estimate: e(30, 35), stock: { usable: 12 }, rules: {} }).why, "NO_LEAD_TIME");
  assert.equal(reorder({ today, estimate: () => ({ ok: false, why: "LITTLE_HISTORY" }), stock: { usable: 1 }, rules }).why, "LITTLE_HISTORY");
  const x = reorder({ today, estimate: e(70, 70), stock: { usable: 60, batches: [{ qty: 60, lastDay: "2026-12-26" }] }, rules });
  assert.deepEqual([x.wasted, x.order, x.flags], [40, 50, ["EXPIRES_FIRST"]]);
  assert.equal(reorder({ today, estimate: e(70, 70), stock: { usable: 0 }, rules, soldToday: 4 }).expected, 66);
  assert.deepEqual(reorder({ today, estimate: e(70, 70), stock: { usable: 0 }, rules: { ...rules, shelfLifeDays: 2 } }).order, 40);
});
test("reports: new and sold-out items are not called dead; waste is valued only where known", () => {
  const v = restrict(practiceShop(NOW), owner), o = new Outlook(v, null);
  assert.deepEqual(deadStock(v, o).map((x) => x.productId), ["polish"]);
  const w = waste(v, range(v, "last30"));
  assert.ok(w.entries > 0 && w.knownCostPaise > 0);
  const m = report(v, o, "month");
  assert.equal(m.now.netPaise, figures(v, range(v, "thisMonth")).netPaise);
  assert.equal(m.trend.reduce((s, d) => s + d.netPaise, 0), m.now.netPaise);
  assert.ok(m.warnings.some((x) => x.code === "COST_UNKNOWN") && m.warnings.some((x) => x.code === "LATE_DEVICES"));
  assert.ok(m.movers.slowUnits.every((x) => x.productId !== "protein" && x.productId !== "monaco"));
  assert.ok(m.orders.unknown.length === v.products.length); // no model: no invented order
});
