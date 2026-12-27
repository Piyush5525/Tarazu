// Estimates for one shop view. Everything here is an estimate and says so;
// recorded figures come from shop/figures.js.
import { bookOf, figures, history, lastDayOf, stockOf, sum } from "../shop/figures.js";
import { addDays, startOf, weekday } from "../shop/time.js";
import { demand } from "./model.js";
import { reorder } from "./reorder.js";

export class Outlook {
  #kept = new Map();
  constructor(view, model) { this.view = view; this.model = model ?? {}; this.book = bookOf(view); }
  /** Weights and volumes are estimated in kg and litres, the size of number the model knows. */
  #history(id) {
    if (!this.#kept.has(id)) { const h = history(this.view, id), k = this.book.products.get(id).unit === "pc" ? 1 : 1000; this.#kept.set(id, { ...h, units: h.units.map((u) => u / k), k }); }
    return this.#kept.get(id);
  }
  history = (id) => this.#history(id);
  demand(id, h) {
    const key = id + ":" + h;
    if (!this.#kept.has(key)) {
      const y = this.#history(id), e = demand(this.model, y, this.book.today, h), k = y.k;
      this.#kept.set(key, { productId: id, ...e, ...(e.ok && { units: e.units * k, low: e.low === null ? null : e.low * k, high: e.high === null ? null : e.high * k }) });
    }
    return this.#kept.get(key);
  }
  order(id) {
    const p = this.book.products.get(id), s = stockOf(this.view, id);
    if (!s) return { ok: false, why: "NOT_ALLOWED", productId: id };
    if (s.disputed || s.onHand === null) return { ok: false, why: "STOCK_UNKNOWN", productId: id };
    const batches = this.view.batches.filter((b) => b.productId === id && b.qty > 0 && !["quarantined", "damaged"].includes(b.status) && lastDayOf(b.date) >= this.book.today).map((b) => ({ qty: b.qty, lastDay: lastDayOf(b.date) }));
    return { productId: id, noDate: s.noDate, ...reorder({ today: this.book.today, estimate: (h) => this.demand(id, h), stock: { usable: s.usable, incoming: s.incoming, batches }, rules: p, soldToday: this.#soldToday(id) }) };
  }
  #soldToday = (id) => figures(this.view, { from: this.book.today, to: this.book.today, until: this.view.observedAt }, new Set([id])).items[0]?.sold ?? 0;
  orders() {
    const all = this.view.products.map((p) => this.order(p.id));
    return { list: all.filter((o) => o.ok && o.order > 0).sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999)), enough: all.filter((o) => o.ok && !o.order), unknown: all.filter((o) => !o.ok) };
  }
  /** Days the usable stock lasts at the expected pace of the next week. */
  daysLeft(id) {
    const e = this.demand(id, 7), s = stockOf(this.view, id);
    if (!s || s.usable === null) return { ok: false, why: "STOCK_UNKNOWN" };
    if (!e.ok) return { ok: false, why: e.why, usable: s.usable };
    return { ok: true, usable: s.usable, perDay: e.units / 7, days: e.units > 0 ? Math.floor(s.usable / (e.units / 7)) : null };
  }
  /** Today: recorded so far, plus what usually still comes after this time of day.
   *  The full-day estimate is never added to what is already recorded. */
  today() {
    const { today, clock, missing, first } = this.book, into = this.view.observedAt - startOf(today, clock), days = [];
    const soFar = figures(this.view, { from: today, to: today, until: this.view.observedAt }).netPaise;
    for (let i = 1; i <= 28; i++) {
      const d = addDays(today, -i);
      if (!first || d < first || missing.has(d)) continue;
      const cut = startOf(d, clock) + into, full = figures(this.view, { from: d, to: d, until: null }).netPaise;
      days.push({ d, rest: full - figures(this.view, { from: d, to: d, until: cut }).netPaise, same: weekday(d) === weekday(today) });
    }
    if (days.length < 14 || days.filter((x) => x.same).length < 2) return { ok: false, why: "LITTLE_HISTORY", knownDays: days.length, soFarPaise: soFar };
    const avg = (a) => a.reduce((s, x) => s + x.rest, 0) / a.length, rest = Math.max(0, Math.round((avg(days) + avg(days.filter((x) => x.same))) / 2)), sorted = days.map((x) => x.rest).sort((a, b) => a - b), at = (q) => Math.max(0, sorted[Math.round(q * (sorted.length - 1))]);
    return { ok: true, soFarPaise: soFar, restPaise: rest, totalPaise: soFar + rest, lowPaise: soFar + Math.min(at(0.1), rest), highPaise: soFar + Math.max(at(0.9), rest), days: days.length };
  }
  /** A single coming day: the average of the last four such weekdays and of the last 28 days. */
  day(ahead) {
    const { today, missing, first } = this.book, day = addDays(today, ahead), all = [];
    for (let i = 1; i <= 28; i++) { const d = addDays(today, -i); if (first && d >= first && !missing.has(d)) all.push({ net: figures(this.view, { from: d, to: d, until: null }).netPaise, same: weekday(d) === weekday(day) }); }
    const same = all.filter((x) => x.same), avg = (a) => a.reduce((s, x) => s + x.net, 0) / a.length;
    if (all.length < 14 || same.length < 2) return { ok: false, why: "LITTLE_HISTORY", knownDays: all.length };
    return { ok: true, paise: Math.max(0, Math.round((avg(all) + avg(same)) / 2)), from: day, to: day, days: 1, left: [] };
  }
  /** Money for the next days: expected units at the average price of the last 28 days. */
  shopMoney(n) {
    const h = [7, 15, 30].find((d) => d >= n);
    const { today } = this.book, f = figures(this.view, { from: addDays(today, -28), to: addDays(today, -1), until: null });
    let paise = 0, known = 0;
    const left = [];
    for (const x of f.items) {
      const e = this.demand(x.productId, h);
      if (!e.ok || !x.sold) { left.push(x.productId); continue; }
      paise += (e.units * (x.grossPaise - x.discountPaise)) / x.sold; known += x.netPaise;
    }
    const all = sum(f.items, "netPaise");
    if (!all || known / all < 0.7) return { ok: false, why: this.model.use ? "LITTLE_HISTORY" : "NO_MODEL" };
    return { ok: true, paise: Math.round((paise * n) / h), from: today, to: addDays(today, n - 1), days: n, left };
  }
}
