// Tara: a read-only shop assistant. She can look; there is no way to write from
// here, not even behind a confirmation. Every number is computed in shop/ and
// forecast/, never by a language model.
import { bookOf, dataState, expiring, figures, outstanding, purchases, repaidBy, stockOf, sum, waste } from "../shop/figures.js";
import { emptyDays, movers, shelf, unsold } from "../shop/reports.js";
import { addDays, daysBetween } from "../shop/time.js";
import { Outlook } from "../forecast/outlook.js";
import { speaker } from "./say.js";
import { checkQuery, languageOf, rangeOf, understand } from "./understand.js";

export const MEMORY_MS = 5 * 60000;
const NEEDS = { bought: ["sales", "balances"], buyers: ["sales", "balances"], collections: ["money"], refunds: ["money"], repaid: ["money", "balances"], creditGiven: ["balances"], outstanding: ["balances"], profit: ["costs", "profit"], stock: ["inventory"], shelf: ["inventory"], expiry: ["inventory"], waste: ["inventory"], reorder: ["inventory", "sales"], reorderWhy: ["inventory", "sales"], daysLeft: ["inventory", "sales"], runout: ["inventory", "sales"], dead: ["inventory", "sales"], stockouts: ["inventory", "sales"], slow: ["inventory", "sales"] };

/** A checked question in, an answer with its figures out. */
export function answer(view, outlook, q, lang, { tomorrow = false } = {}) {
  const s = speaker(lang), book = bookOf(view), clock = book.clock, now = view.observedAt, zone = view.shop.zone, can = view.viewer.can, P = (id) => book.products.get(id), name = (id) => P(id).name;
  const out = { kind: "answer", lang: s.lang, text: "", lines: [], notes: [], query: q, report: null, figures: null };
  const need = [...(NEEDS[q.metric] ?? ["sales"]), ...(q.basis === "profit" ? ["costs", "profit"] : [])];
  if (need.some((r) => !can[r])) return { ...out, kind: "notAllowed", text: s.t("notAllowed"), query: { v: 1, metric: q.metric } };
  if (q.products?.some((id) => !P(id))) return { ...out, kind: "unknown", text: s.t("WHICH_PRODUCT") };
  const ids = q.products ?? (q.group ? view.products.filter((p) => p.category === q.group).map((p) => p.id) : null), only = ids && new Set(ids);
  if (ids && !ids.length) return { ...out, kind: "unknown", text: s.t("WHICH_PRODUCT") };
  const label = !ids ? null : ids.length === 1 ? name(ids[0]) : q.group ? s.group(q.group) : ids.map(name).join(" + ");
  const person = (id) => view.dues.find((d) => d.customerId === id), who = [...(q.customers ?? []), ...(q.customerId ? [q.customerId] : [])];
  if (who.some((id) => !person(id)) || (q.metric === "bought" && !q.customerId)) return { ...out, kind: "unknown", text: s.t("NOT_UNDERSTOOD") };
  // Without dates, a question about a customer covers everything written down; the answer names the dates.
  const everything = { from: book.first ?? book.today, to: book.today, until: now }, all = !q.period && (["bought", "buyers"].includes(q.metric) || (q.metric === "repaid" && q.customerId));
  const usual = ["dead", "stockouts"].includes(q.metric) ? "last30" : null, range = all ? everything : q.period || usual ? rangeOf(q.period ?? usual, now, clock) : null, time = s.time(now, zone);
  const when = (r) => { const one = r.from === r.to; if (one && r.to === book.today && r.until) return s.t("today", { t: time, a: s.day(r.to) }); if (one && r.to === addDays(book.today, -1)) return s.t("yesterday", { a: s.day(r.to) }); if (one) return s.t("onday", { a: s.day(r.from) }); return r.until && r.to === book.today ? s.t("spanSoFar", { a: s.day(r.from), b: s.day(r.to), t: time }) : s.t("span", { a: s.day(r.from), b: s.day(r.to) }); };
  const mid = (text) => (lang === "en" ? text.charAt(0).toLowerCase() + text.slice(1) : text), W = range && mid(when(range));
  const fewer = (list, n = 6) => list.length > n ? [...list.slice(0, n), s.t("more", { n: list.length - n })].join(", ") : list.join(", ");
  const compare = (get, given) => {
    const c = q.compare === true || !q.compare ? range.compare ?? range : rangeOf(q.compare, now, clock);
    // Two running periods: cut the other one at the same point, so like meets like.
    const r = q.compare && q.compare !== true && range.until && daysBetween(c.from, c.to) >= daysBetween(range.from, range.to) && range.compare.from === c.from ? range.compare : c;
    const v = get(r), then = r.until && r.to !== book.today ? (r.from === r.to ? s.t("cutday", { a: s.day(r.from) }) : s.t("cutoff", { a: s.day(r.from), b: s.day(r.to) })) : mid(when(r)), pct = v > 0 ? Math.round((Math.abs(given - v) * 100) / v) + "%" : null;
    out.compare = { range: r, paise: v };
    out.lines.push(pct === null || given < 0 ? s.t("compareNone", { then, v: s.money(v) }) : given === v ? s.t("compareSame", { then, v: s.money(v) }) : s.t(given > v ? "compareUp" : "compareDown", { then, v: s.money(v), pct }));
  };
  const cantEstimate = (e, item) => (e.why === "NO_MODEL" ? s.t("noModel") : e.why === "NO_LEAD_TIME" ? s.t("NO_LEAD_TIME", { item }) : e.why === "STOCK_UNKNOWN" ? s.t("stockUnknown", { item }) : s.t("little", { item, d: e.knownDays ?? 0 }));
  const costMissing = (p) => { if (p && !p.complete) out.lines.push(s.t("costMissing", { v: s.money(p.unknownNetPaise), items: fewer(p.withoutCost.map(name), 3) })); };
  const f = range && figures(view, range, only);
  if (f) out.figures = { net: f.netPaise, gross: f.grossPaise, returns: f.returnsPaise, discount: f.discountPaise };
  if (f?.profit && q.metric === "profit") Object.assign(out.figures, { profit: f.profit.grossProfitPaise, unknownNet: f.profit.unknownNetPaise });

  switch (q.metric) {
    case "soldList": {
      const list = f.items.filter((x) => x.sold > 0).sort((a, b) => b.netPaise - a.netPaise);
      out.figures.products = list.map((x) => x.productId);
      if (!list.length) { out.text = s.t("salesNone", { when: W }); break; }
      out.text = s.t("soldList", { when: W, n: list.length });
      out.lines.push(...list.slice(0, 12).map((x) => `${name(x.productId)}: ${s.qty(x.sold - x.returned, P(x.productId))}, ${s.money(x.netPaise)}${x.returned ? ` (${s.t("soldBack", { q: s.qty(x.returned, P(x.productId)) })})` : ""}`));
      if (list.length > 12) out.lines.push(s.t("more", { n: list.length - 12 }));
      out.lines.push(s.t("allTotal", { v: s.money(f.netPaise) }));
      break;
    }
    case "bills":
      out.figures = { bills: f.bills };
      out.text = (ids ? label + ": " : "") + s.t("bills", { when: W, n: s.n(f.bills) });
      if (q.compare) { const r = q.compare === true ? range.compare : rangeOf(q.compare, now, clock), n = figures(view, r, only).bills; out.compare = { range: r, bills: n }; out.lines.push(s.t("compareNone", { then: mid(when(r)), v: s.t("billsN", { n: s.n(n) }) })); }
      out.lines.push(s.t("billsNote"));
      break;
    case "bought": {
      const all = purchases(view, range, only), x = all.people.find((p) => p.customerId === q.customerId), one = person(q.customerId).name, last = book.facts.findLast((x) => x.type === "sale" && x.customerId === q.customerId && (!only || x.lines.some((l) => only.has(l.productId))));
      out.figures = { net: x?.netPaise ?? 0, units: Object.fromEntries((x?.items ?? []).map((i) => [i.productId, i.sold - i.returned])) };
      out.text = (ids ? label + ": " : "") + (x ? s.t("bought", { name: one, when: W, v: s.money(x.netPaise) }) : s.t("boughtNone", { name: one, when: W }));
      if (x) { const l = [...x.items].sort((a, b) => b.netPaise - a.netPaise); out.lines.push(...l.slice(0, 8).map((i) => `${name(i.productId)}: ${s.qty(i.sold - i.returned, P(i.productId))}, ${s.money(i.netPaise)}${i.returned ? ` (${s.t("soldBack", { q: s.qty(i.returned, P(i.productId)) })})` : ""}`)); if (l.length > 8) out.lines.push(s.t("more", { n: l.length - 8 })); }
      if (last) out.lines.push(s.t("lastBought", { a: s.day(last.day) }));
      if (q.compare && q.period) compare((r) => purchases(view, r, only).people.find((p) => p.customerId === q.customerId)?.netPaise ?? 0, x?.netPaise ?? 0);
      out.lines.push(s.t("namedOnly", { n: s.n(all.unnamed) }));
      break;
    }
    case "buyers": {
      const all = purchases(view, range, only), get = (id) => all.people.find((p) => p.customerId === id) ?? { customerId: id, netPaise: 0, bills: 0 }, list = (q.customers ? q.customers.map(get).sort((a, b) => b.netPaise - a.netPaise) : all.people).filter((p) => person(p.customerId)), best = list.filter((p) => p.netPaise === list[0].netPaise);
      out.figures = { buyers: Object.fromEntries(list.map((p) => [p.customerId, p.netPaise])) };
      if (!list.some((p) => p.netPaise > 0)) out.text = s.t("buyersNone", { when: W });
      else {
        out.text = s.t(best.length > 1 ? "buyersSame" : list.length === 2 && q.customers ? "buyersMore" : "buyersTop", { when: W, name: fewer(best.map((p) => person(p.customerId).name), 4), v: s.money(best[0].netPaise) });
        out.lines.push(...list.slice(0, 6).map((p, i) => `${i + 1}. ${person(p.customerId).name}: ${s.money(p.netPaise)} (${s.t("billsN", { n: p.bills })})`)); if (list.length > 6) out.lines.push(s.t("more", { n: list.length - 6 }));
      }
      if (ids) out.text = label + ": " + out.text;
      out.lines.push(s.t("namedOnly", { n: s.n(all.unnamed) }));
      break;
    }
    case "sales":
      out.text = !f.bills && !f.returnCount ? s.t("salesNone", { when: W }) : !f.bills ? s.t("onlyReturns", { when: W, returns: s.money(f.returnsPaise) }) : s.t("sales", { when: W, net: s.money(f.netPaise) });
      if (f.bills) out.lines.push(s.t("gross", { v: s.money(f.grossPaise), bills: s.n(f.bills) }));
      if (f.discountPaise) out.lines.push(s.t("discount", { v: s.money(f.discountPaise) }));
      if (f.returnsPaise) out.lines.push(s.t("returned", { v: s.money(f.returnsPaise) }));
      if (q.compare) compare((r) => figures(view, r).netPaise, f.netPaise);
      break;
    case "itemSales": {
      const one = (id) => { const x = f.items.find((i) => i.productId === id); return x?.sold ? s.t("itemSales", { item: name(id), qty: s.qty(x.sold - x.returned, P(id)), when: W, net: s.money(x.netPaise) }) : s.t("itemNone", { item: name(id), when: W }); };
      if (ids.length === 1) out.text = one(ids[0]); else { out.text = `${label}: ${s.t("sales", { when: W, net: s.money(f.netPaise) })}`; out.lines.push(...ids.map(one)); }
      out.figures.units = sum(f.items, "sold") - sum(f.items, "returned");
      if (q.compare) compare((r) => figures(view, r, only).netPaise, f.netPaise);
      break;
    }
    case "collections": {
      const part = (w) => ({ in: s.money(f[w].receivedPaise), when: W });
      Object.assign(out.figures, { cashIn: f.cash.receivedPaise, cashOut: f.cash.refundedPaise, cashNet: f.cash.netPaise, upiIn: f.upi.receivedPaise, upiOut: f.upi.refundedPaise, upiNet: f.upi.netPaise });
      out.text = q.way ? s.t(q.way + "Is", part(q.way)) : s.t("collections", { when: W, cash: s.money(f.cash.receivedPaise), upi: s.money(f.upi.receivedPaise) });
      for (const w of q.way ? [q.way] : ["cash", "upi"]) if (f[w].refundedPaise) out.lines.push(s.t("gaveBack", { way: s.t(w), out: s.money(f[w].refundedPaise), net: s.money(f[w].netPaise) }));
      const back = q.way === "cash" ? f.repaidCashPaise : q.way === "upi" ? f.repaidUpiPaise : f.repaidPaise;
      if (back && can.balances) out.lines.push(s.t("withDues", { v: s.money(back) }));
      if (f.unknownWay.receivedPaise) out.lines.push(s.t("unknownWay", { v: s.money(f.unknownWay.receivedPaise) }));
      if (q.compare) compare((r) => { const g = figures(view, r); return q.way ? g[q.way].receivedPaise : g.receivedPaise; }, q.way ? f[q.way].receivedPaise : f.receivedPaise);
      break;
    }
    case "refunds": {
      const v = q.way ? f[q.way].refundedPaise : f.refundedPaise;
      out.figures.refunded = v;
      out.text = s.t("refunds", { when: W, v: s.money(f.refundedPaise), cash: s.money(f.cash?.refundedPaise ?? 0), upi: s.money(f.upi?.refundedPaise ?? 0) });
      if (q.compare) compare((r) => { const g = figures(view, r, only); return q.way ? g[q.way].refundedPaise : g.refundedPaise; }, v);
      if (f.creditCutPaise) out.lines.push(s.t("duesCut", { v: s.money(f.creditCutPaise) }));
      break;
    }
    case "creditGiven": out.figures.credit = f.creditSalesPaise; out.text = s.t("creditGiven", { when: W, v: s.money(f.creditSalesPaise) }); if (q.compare) compare((r) => figures(view, r).creditSalesPaise, f.creditSalesPaise); break;
    case "repaid": if (q.customerId) { const r = repaidBy(view, range, q.customerId); out.figures = { repaid: r.paise }; out.text = s.t("repaidBy", { name: person(q.customerId).name, when: W, v: s.money(r.paise) }); out.lines.push(...r.rows.slice(-5).map((x) => `${s.day(x.day)}: ${s.money(x.paise)}`)); if (q.compare && q.period) compare((x) => repaidBy(view, x, q.customerId).paise, r.paise); break; } out.figures.repaid = f.repaidPaise; out.text = s.t("repaid", { when: W, v: s.money(f.repaidPaise), cash: s.money(f.repaidCashPaise), upi: s.money(f.repaidUpiPaise) }); if (q.compare) compare((r) => figures(view, r).repaidPaise, f.repaidPaise); break;
    case "outstanding": {
      const o = outstanding(view), one = q.customerId && view.dues.find((d) => d.customerId === q.customerId);
      out.figures = { outstanding: one ? one.paise : o.totalPaise };
      if (q.customers) { const l = q.customers.map(person).sort((a, b) => b.paise - a.paise); out.figures = { outstanding: Object.fromEntries(l.map((d) => [d.customerId, d.paise])) }; out.text = l.map((d) => s.t("owes", { name: d.name, v: s.money(Math.max(0, d.paise)) })).join(" "); }
      else if (one) out.text = s.t("owes", { name: one.name, v: s.money(Math.max(0, one.paise)) });
      else { out.text = s.t("outstanding", { v: s.money(o.totalPaise), n: o.customers }); out.lines.push(...o.list.slice(0, 5).map((d) => `${d.name}: ${s.money(d.paise)}`)); }
      break;
    }
    case "profit": {
      const p = f.profit;
      out.text = p.grossProfitPaise === null ? s.t("profitUnknown", { when: W }) : s.t(p.complete ? "profit" : "profitPart", { when: W, v: s.money(p.grossProfitPaise) });
      if (ids) out.text = label + ": " + out.text;
      costMissing(p);
      out.lines.push(s.t("profitNote"));
      if (q.compare && p.grossProfitPaise !== null) compare((r) => figures(view, r, only).profit.grossProfitPaise ?? 0, p.grossProfitPaise);
      break;
    }
    case "top": {
      const m = movers(view, range, 5, only), by = q.basis ?? "units", list = (by === "units" ? m.byUnits : by === "money" ? m.byMoney : m.byProfit).filter((x) => x.sold > 0), v = (x) => (by === "units" ? s.qty(x.sold - x.returned, P(x.productId)) : s.money(by === "money" ? x.netPaise : x.profitPaise));
      if (!list.length) { out.text = s.t("salesNone", { when: W }); break; }
      out.figures.top = list.map((x) => x.productId);
      out.text = s.t({ units: "topUnits", money: "topMoney", profit: "topProfit" }[by], { when: W, item: name(list[0].productId), v: v(list[0]) });
      out.lines.push(...list.slice(1).map((x, i) => `${i + 2}. ${name(x.productId)}: ${v(x)}`));
      if (by === "profit") costMissing(f.profit);
      break;
    }
    case "slow": {
      const m = movers(view, range, 5, only), list = q.basis === "money" ? m.slowMoney : m.slowUnits, zero = m.noSale.length ? [s.t("slowZero", { items: fewer(m.noSale.map(name)) })] : [], v = (x) => (q.basis === "money" ? s.money(x.netPaise) : s.qty(x.units, P(x.productId)));
      if (!list.length) { out.text = s.t("salesNone", { when: W }); out.lines.push(...zero); break; }
      out.figures.slow = list.map((x) => x.productId);
      out.text = s.t("slowIs", { when: W, item: name(list[0].productId), v: v(list[0]) });
      out.lines.push(...list.slice(1).map((x, i) => `${i + 2}. ${name(x.productId)}: ${v(x)}`), ...zero, s.t("newNote"));
      break;
    }
    case "dead": {
      const d = unsold(view, outlook, range, only), row = (x) => s.t(x.lastSold ? "deadRow" : "deadNever", { item: name(x.productId), qty: s.qty(x.qty, P(x.productId)), d: x.days, a: x.lastSold && s.day(x.lastSold) }) + (x.past ? s.t("deadPast", { q: s.qty(x.past, P(x.productId)) }) : "") + (x.writtenOff ? s.t("deadOff", { q: s.qty(x.writtenOff, P(x.productId)) }) : "");
      out.figures = { dead: d.unsold.map((x) => x.productId), notCounted: { new: d.new, empty: d.empty, past: d.past, unclear: d.unclear } };
      if (ids?.length === 1) { const x = f.items.find((i) => i.productId === ids[0]); out.text = x?.sold ? s.t("itemSales", { item: label, qty: s.qty(x.sold - x.returned, P(ids[0])), when: W, net: s.money(x.netPaise) }) : s.t("itemNone", { item: label, when: W }); }
      else out.text = d.unsold.length ? s.t("dead", { when: W, n: d.unsold.length }) : s.t("deadNone", { when: W });
      out.lines.push(...d.unsold.slice(0, 8).map(row)); if (d.unsold.length > 8) out.lines.push(s.t("more", { n: d.unsold.length - 8 }));
      for (const k of ["new", "empty", "past", "unclear"]) if (d[k].length) out.lines.push(s.t("u_" + k, { items: fewer(d[k].map(name)) }));
      break;
    }
    case "stockouts": {
      const e = emptyDays(view, outlook, range, only).sort((a, b) => b.days - a.days);
      out.figures = { emptyDays: Object.fromEntries(e.map((x) => [x.productId, x.days])) };
      out.text = e.length ? s.t("stockouts", { when: W, n: e.length }) : s.t("stockoutsNone", { when: W });
      out.lines.push(...e.slice(0, 8).map((x) => s.t("stockoutRow", { item: name(x.productId), d: x.days }))); if (e.length > 8) out.lines.push(s.t("more", { n: e.length - 8 }));
      break;
    }
    case "stock": {
      const rows = ids.map((id) => stockOf(view, id)), line = (x) => (x.usable === null ? s.t("stockUnknown", { item: name(x.productId) }) : x.usable ? s.t("stock", { item: name(x.productId), qty: s.qty(x.usable, P(x.productId)) }) : s.t("stockNone", { item: name(x.productId) })), known = rows.filter((x) => x.usable !== null);
      out.figures = { usable: Object.fromEntries(known.map((x) => [x.productId, x.usable])) };
      const kinds = new Set(ids.map((id) => P(id).unit + P(id).unitLabel));
      if (rows.length === 1) out.text = line(rows[0]);
      else { out.lines.push(...rows.map(line)); out.text = kinds.size === 1 && known.length === rows.length ? s.t("stockGroup", { group: label, qty: s.qty(sum(known, "usable"), P(ids[0])) }) : label + ":"; } // kg and packets are never added up
      for (const x of known) {
        const held = [["expired", "h_expired"], ["pastBestBefore", "h_best"], ["quarantined", "h_held"], ["reserved", "h_reserved"]].filter(([k]) => x[k]).map(([k, w]) => s.t(w, { q: s.qty(x[k], P(x.productId)) })), pre = rows.length > 1 ? name(x.productId) + ": " : "";
        if (held.length) out.lines.push(pre + s.t("heldBack", { v: held.join(", ") }));
        if (x.incoming) out.lines.push(pre + s.t("coming", { v: s.qty(x.incoming, P(x.productId)) }));
      }
      break;
    }
    case "shelf": {
      const x = shelf(view), list = (r, amount) => fewer(r.map((y) => name(y.productId) + (amount ? ` (${s.qty(y.usable, P(y.productId))})` : "")), 8);
      out.figures = { out: x.out.map((y) => y.productId), low: x.low.map((y) => y.productId) };
      const a = x.out.length ? s.t("shelfOut", { v: list(x.out) }) : s.t("shelfOutNone"), b = x.low.length ? s.t("shelfLow", { v: list(x.low, true) }) : s.t("shelfLowNone");
      if (q.part === "low") { out.text = b; if (x.out.length) out.lines.push(a); } else { out.text = a; if (q.part !== "out") out.lines.push(b); }
      const old = x.out.filter((y) => y.expired + y.pastBestBefore > 0); // finished for selling, yet still lying there
      if (old.length) out.lines.push(s.t("shelfPast", { items: fewer(old.map((y) => `${name(y.productId)} (${s.qty(y.expired + y.pastBestBefore, P(y.productId))})`)) }));
      break;
    }
    case "expiry": {
      const e = expiring(view, q.days ?? 30), mine = (r) => !only || only.has(r.productId), row = (r) => `${name(r.productId)}: ${s.qty(r.qty, P(r.productId))}, ${s.t("k_" + r.kind)} ${s.date(r.shown)}`, soon = e.soon.filter(mine), past = e.past.filter(mine), un = [...new Set(e.undated.filter(mine).map((r) => name(r.productId)))];
      out.figures = { soon: soon.map((r) => r.batchId), past: past.map((r) => r.batchId) };
      if (q.part === "past") { out.text = past.length ? s.t("past", { n: past.length }) : s.t("pastNone"); out.lines.push(...past.slice(0, 8).map(row)); }
      else {
        out.text = soon.length ? s.t("expiry", { n: soon.length, to: s.day(e.to) }) : s.t("expiryNone", { to: s.day(e.to) });
        const n7 = soon.filter((r) => r.lastDay <= addDays(book.today, 7)).length;
        if ((q.days ?? 30) > 7 && soon.length) out.lines.push(s.t("expirySoon", { n: n7 }));
        out.lines.push(...soon.slice(0, 8).map(row)); if (soon.length > 8) out.lines.push(s.t("more", { n: soon.length - 8 }));
        if (past.length) out.lines.push(s.t("past", { n: past.length }));
      }
      if (un.length) out.lines.push(s.t("noDate", { items: fewer(un, 4) }));
      break;
    }
    case "waste": {
      const w = waste(view, range), rows = w.rows.filter((r) => !only || only.has(r.productId)), known = rows.reduce((t, r) => t + (r.costPaise ?? 0), 0);
      out.figures = { entries: rows.length, cost: can.costs ? known : null };
      out.figures.why = { expired: 0, damaged: 0, lost: 0 }; for (const r of rows) out.figures.why[r.why]++;
      out.text = !rows.length ? s.t("wasteNone", { when: W }) : can.costs ? s.t("waste", { when: W, n: rows.length, v: s.money(known) }) : s.t("wasteNoCost", { when: W, n: rows.length });
      const total = new Map(); for (const r of rows) total.set(r.productId, (total.get(r.productId) ?? 0) + r.qty);
      out.lines.push(...[...total].slice(0, 6).map(([id, n]) => `${name(id)}: ${s.qty(n, P(id))}`));
      if (rows.length) out.lines.push(s.t("wasteWhy", { a: out.figures.why.expired, b: out.figures.why.damaged, c: out.figures.why.lost }));
      out.lines.push(s.t("wasteOnly"));
      break;
    }
    case "forecastToday": {
      const e = outlook.today();
      out.estimate = true; out.figures = { soFar: e.soFarPaise, total: e.totalPaise ?? null };
      if (!e.ok) { out.text = s.t("little", { item: view.shop.name, d: e.knownDays }); out.lines.push(s.t("sales", { when: mid(when({ from: book.today, to: book.today, until: now })), net: s.money(e.soFarPaise) })); break; }
      out.text = s.t("fToday", { v: s.about(e.totalPaise) });
      out.lines.push(s.t("fTodayParts", { a: s.money(e.soFarPaise), b: s.about(e.restPaise) }), s.t("between", { a: s.about(e.lowPaise), b: s.about(e.highPaise) }));
      break;
    }
    case "forecastShop": {
      const n = Math.min(30, q.days ?? 7), e = n <= 2 ? outlook.day(n) : outlook.shopMoney(n);
      out.estimate = true;
      if (!e.ok) { out.text = e.why === "NO_MODEL" ? s.t("noModel") : s.t("little", { item: view.shop.name, d: e.knownDays ?? 0 }); break; }
      out.figures = { expected: e.paise, from: e.from, to: e.to };
      out.text = s.t("fShop", { when: mid(n === 1 ? s.t("tomorrow", { a: s.day(e.from) }) : n === 2 ? s.t("onday", { a: s.day(e.from) }) : s.t("fdays", { n, a: s.day(e.from), b: s.day(e.to) })), v: s.about(e.paise) });
      break;
    }
    case "forecastItem": {
      const n = Math.min(30, q.days ?? 7), h = [7, 15, 30].find((d) => d >= n), w = tomorrow || n === 1 ? mid(s.t("tomorrow", { a: s.day(addDays(book.today, 1)) })) : mid(s.t("fdays", { n, a: s.day(book.today), b: s.day(addDays(book.today, n - 1)) }));
      out.estimate = true; out.figures = { expected: {} };
      const row = (id) => { const e = outlook.demand(id, h); if (!e.ok) return cantEstimate(e, name(id)); const u = (x) => Math.round((x * n) / h); out.figures.expected[id] = u(e.units); return s.t("fItem", { item: name(id), qty: s.qty(u(e.units), P(id)), when: w }) + (e.high && n > 1 ? " " + s.t("between", { a: s.qty(u(e.low), P(id)), b: s.qty(u(e.high), P(id)) }) : ""); };
      const rows = ids.map(row);
      out.text = rows[0]; out.lines.push(...rows.slice(1));
      break;
    }
    case "reorder": case "reorderWhy": {
      out.estimate = true;
      const why = (o) => [s.t("sums", { d: o.cover, a: s.qty(o.expected, P(o.productId)), b: s.qty(o.reserve, P(o.productId)), c: s.qty(o.usable, P(o.productId)), e: s.qty(o.incoming, P(o.productId)), need: s.qty(o.need, P(o.productId)) }), ...o.flags.map((k) => s.t(k, { c: s.qty(o.caseSize, P(o.productId)), w: s.qty(o.wasted, P(o.productId)) }))];
      const one = (o) => (o.ok ? s.t(o.order ? "orderOne" : "orderZero", { item: name(o.productId), qty: s.qty(o.order, P(o.productId)) }) : cantEstimate(o, name(o.productId)));
      if (ids) { const all = ids.map((id) => outlook.order(id)); out.figures = { order: Object.fromEntries(all.map((o) => [o.productId, o.ok ? o.order : null])) }; out.text = one(all[0]); if (all[0].ok) out.lines.push(...why(all[0])); for (const o of all.slice(1)) out.lines.push(one(o), ...(o.ok ? why(o) : [])); }
      else {
        const o = outlook.orders(); out.figures = { order: Object.fromEntries(o.list.map((x) => [x.productId, x.order])) };
        if (!o.list.length && o.unknown.length === view.products.length) { out.text = cantEstimate(o.unknown[0] ?? { why: "NO_MODEL" }, view.shop.name); break; }
        out.text = o.list.length ? s.t("order", { n: o.list.length }) : s.t("orderNone");
        out.lines.push(...o.list.slice(0, q.metric === "reorderWhy" ? 3 : 8).flatMap((x) => (q.metric === "reorderWhy" ? [one(x), ...why(x)] : [`${name(x.productId)}: ${s.qty(x.order, P(x.productId))}`])));
        if (o.list.length > 8 && q.metric === "reorder") out.lines.push(s.t("more", { n: o.list.length - 8 }));
        if (o.unknown.length) out.lines.push(s.t("notCounted", { items: fewer(o.unknown.map((x) => name(x.productId)), 4) }));
      }
      if (q.aim === "profit") out.text = s.t("noPromise") + " " + out.text;
      out.lines.push(s.t("noOrder"));
      break;
    }
    case "daysLeft": {
      out.estimate = true;
      const row = (id) => { const l = outlook.daysLeft(id); return { id, l, text: !l.ok ? cantEstimate(l, name(id)) : l.days === null || l.days > 90 ? s.t("daysLong", { item: name(id), qty: s.qty(l.usable, P(id)) }) : s.t("daysLeft", { item: name(id), d: l.days, qty: s.qty(l.usable, P(id)) }) }; };
      const rows = (ids ?? view.products.map((p) => p.id)).map(row), sorted = ids ? rows : rows.filter((r) => r.l.ok && r.l.days !== null).sort((a, b) => a.l.days - b.l.days).slice(0, 6);
      out.figures = { days: Object.fromEntries(sorted.map((r) => [r.id, r.l.ok ? r.l.days : null])) };
      if (ids && rows.length === 1) out.text = rows[0].text; else if (!sorted.length) out.text = rows[0]?.text ?? s.t("noModel"); else { out.text = s.t("daysList"); out.lines.push(...sorted.map((r) => r.text)); }
      break;
    }
    case "runout": {
      out.estimate = true;
      const all = (ids ?? view.products.map((p) => p.id)).map((id) => outlook.order(id)), risky = all.filter((o) => o.ok && o.runsOutBeforeDelivery).sort((a, b) => a.daysLeft - b.daysLeft), blind = all.filter((o) => !o.ok);
      out.figures = { risky: risky.map((o) => o.productId) };
      if (blind.length === all.length) { out.text = cantEstimate(blind[0] ?? { why: "NO_MODEL" }, view.shop.name); break; }
      out.text = risky.length ? s.t("runout", { n: risky.length }) : s.t("runoutNone");
      out.lines.push(...risky.map((o) => s.t("runoutRow", { item: name(o.productId), qty: s.qty(o.usable, P(o.productId)), d: o.daysLeft, l: o.leadDays })));
      if (blind.length) out.lines.push(s.t("notCounted", { items: fewer(blind.map((x) => name(x.productId)), 4) }));
      break;
    }
    case "report": out.text = s.t(q.report === "month" ? "reportMonth" : "reportWeek", { when: W, v: s.money(f.netPaise) }); break;
  }
  if (q.compare && !out.compare) out.lines.push(s.t("onePeriod")); // never silently leave out half of the question
  if (out.estimate) out.lines.push(s.t("estimate"));
  if (range) { const kind = { thisWeek: ["week", "this"], lastWeek: ["week", "last"], thisMonth: ["month", "this"], lastMonth: ["month", "last"] }[q.period]; if (kind) out.report = { kind: kind[0], which: kind[1] }; }
  out.range = range;

  // What these records may be missing goes with every answer.
  const d = dataState(view), when2 = (ms) => `${s.day(new Date(ms + 330 * 60000).toISOString().slice(0, 10))} ${s.time(ms, zone)}`;
  out.asOf = now;
  if (d.lastSyncAt && (d.offline || d.lateDevices.length)) out.notes.push(s.t("n_phone", { t: when2(d.lastSyncAt) })); else if (!d.lastSyncAt) out.notes.push(s.t("n_never")); else out.notes.push(s.t("n_asof", { t: when2(now) }));
  if (d.lateDevices.length) out.notes.push(s.t("n_late", { names: d.lateDevices.join(", ") }));
  if (f?.missingDays.length) out.notes.push(s.t("n_missing", { days: f.missingDays.map(s.day).join(", ") }));
  if (f?.startsBeforeRecords && book.first) out.notes.push(s.t("n_start", { day: s.day(book.first) }));
  if (d.clash) out.notes.push(s.t("n_clash"));
  return out;
}

/** One conversation. Open a new view for every question, so rights and records are always current. */
export class Tara {
  #epoch = 0; #turn = 0; #last = null; #views = new WeakMap();
  constructor({ reader, shopId, model = null, lang = "auto", online = null }) { Object.assign(this, { reader, shopId, model, lang, online }); }
  /** Another shop, person or a cleared chat: nothing of the old talk stays. */
  reset({ shopId = this.shopId } = {}) { this.shopId = shopId; this.#epoch++; this.#last = null; }
  get remembers() { return !!this.#last; }
  cancel() { this.#turn++; }

  async ask(text) { return this.#answer((view) => this.#understand(text, view), text); }
  /** A tapped choice. It carries a checked question, not text. */
  async choose(option) { return this.#answer(async () => (checkQuery(option.query) ? { kind: "unknown", why: "NOT_UNDERSTOOD" } : { kind: "query", query: option.query, tomorrow: !!option.tomorrow }), option.said ?? "", option.lang); }

  async #understand(text, view) {
    const book = bookOf(view), keep = this.#last, last = keep && keep.viewer === view.viewer.id && view.observedAt - keep.at < MEMORY_MS && view.observedAt >= keep.at ? keep.query : null;
    const local = understand(text, { view, now: view.observedAt, clock: book.clock, last });
    // The online helper is asked only when the words were not understood here, and
    // only proposes a question. Products still have to be named in this shop.
    if (!this.online || local.kind !== "unknown" || local.why !== "NOT_UNDERSTOOD") return local;
    const q = await this.online.propose(text).catch(() => null);
    return q && !checkQuery(q) && !(q.products ?? []).some((id) => !book.products.has(id)) ? { kind: "query", query: q, online: true } : local;
  }
  async #answer(find, text, fixedLang) {
    const epoch = this.#epoch, turn = ++this.#turn, shopId = this.shopId, stale = () => epoch !== this.#epoch || turn !== this.#turn;
    const lang = fixedLang ?? (this.lang === "auto" ? languageOf(text, "en") : this.lang), s = speaker(lang), base = { lang: s.lang, lines: [], notes: [], options: [] };
    const opened = await this.reader.open(shopId);
    if (stale()) return { kind: "stale" };
    if (!opened.ok) { this.#last = null; return { ...base, kind: opened.code === "NOT_ALLOWED" ? "notAllowed" : "unknown", text: s.t(opened.code === "NOT_ALLOWED" ? "notAllowed" : "BAD_DATA"), problems: opened.problems }; }
    const view = opened.view, u = await find(view);
    if (stale()) return { kind: "stale" };
    if (u.kind === "query") {
      if (u.query.metric === "reorderWhy" && !u.query.products && !(this.#last && ["reorder", "runout", "daysLeft", "reorderWhy"].includes(this.#last.query.metric))) return { ...base, kind: "ask", text: s.t("whyFirst") };
      const a = { options: [], online: !!u.online, corrected: u.fixed ?? [], ...answer(view, this.outlook(view), u.query, lang, { tomorrow: u.tomorrow }) };
      if (a.kind === "answer") this.#last = { query: u.query, at: view.observedAt, viewer: view.viewer.id };
      return a;
    }
    if (u.kind === "refuse") return { ...base, kind: "refuse", text: s.t("refuse_" + u.what) };
    if (u.kind === "hello" || u.kind === "help") return { ...base, kind: "hello", text: s.t("hello") };
    if (u.kind === "thanks") return { ...base, kind: "hello", text: s.t("thanks") };
    if (u.kind === "unknown") return { ...base, kind: "unknown", text: s.t(u.why) };
    return { ...base, kind: "ask", ask: u.ask, text: s.t(u.ask, { said: u.said ?? "" }), options: this.#options(u, view, s) };
  }
  outlook(view) { if (!this.#views.has(view)) this.#views.set(view, new Outlook(view, this.model)); return this.#views.get(view); }
  #options(u, view, s) {
    const o = (label, query, more) => ({ label, query, lang: s.lang, ...more }), name = (id) => bookOf(view).products.get(id).name, per = (p) => ({ v: 1, metric: "sales", ...u.query, period: p }), v = view.viewer.can;
    const full = (q) => { const x = { ...q }; if (["soldList", "bills", "sales", "itemSales", "collections", "refunds", "creditGiven", "repaid", "profit"].includes(x.metric)) x.period ??= "today"; if (["top", "slow", "stockouts"].includes(x.metric)) x.period ??= "last30"; if (x.metric === "waste") x.period ??= "thisMonth"; if (x.metric === "report") x.period ??= x.report === "month" ? "thisMonth" : "thisWeek"; if (!["forecastItem", "forecastShop", "expiry"].includes(x.metric)) delete x.days; for (const k in x) if (x[k] == null) delete x[k]; return x; };
    switch (u.ask) {
      case "WHICH_ONE": case "NO_SUCH_SIZE": { const q = u.query ?? { v: 1, metric: "stock" }, list = u.products.slice(0, 6).map((id) => o(name(id), full({ ...q, products: [id] }))); if (u.ask === "WHICH_ONE" && u.products.length <= 6) list.push(o(s.t("ALL"), full({ ...q, products: u.products }))); return list; }
      // One tap goes on without the odd word. The answer names what it covers.
      case "UNKNOWN_WORD": return u.query && !(u.query.products?.length > 1) && !checkQuery(full(u.query)) ? [o(s.t("o_without", { said: u.said }), full(u.query))] : [];
      case "KAL": { const q = { v: 1, metric: "sales", ...u.query }, f = q.metric === "itemSales" ? { v: 1, metric: "forecastItem", days: 1, products: q.products, group: q.group } : { v: 1, metric: "forecastShop", days: 1 }; return [o(s.t("o_yesterday"), full({ ...q, period: "yesterday" })), ...(["sales", "itemSales"].includes(q.metric) ? [o(s.t("o_tomorrow"), full(f), { tomorrow: true })] : [])]; }
      case "UNSOLD_OR_WASTE": { const who = { products: u.products, group: u.group }; return [o(s.t("o_unsold"), full({ v: 1, metric: "dead", period: u.period, ...who })), o(s.t("o_waste"), full({ v: 1, metric: "waste", period: u.period, ...who })), o(s.t("o_past"), full({ v: 1, metric: "expiry", part: "past", days: 30, ...who }))]; }
      case "ACTUAL_OR_EXPECTED": return [o(s.t("o_actual"), { v: 1, metric: "sales", period: "today" }), o(s.t("o_expected"), { v: 1, metric: "forecastToday" })];
      case "SALES_OR_PROFIT": { const p = u.period ?? (u.top ? "last30" : "today"); return u.top ? [o(s.t("o_sales"), { v: 1, metric: "top", basis: "money", period: p }), ...(v.profit && v.costs ? [o(s.t("o_profit"), { v: 1, metric: "top", basis: "profit", period: p })] : [])] : [o(s.t("o_sales"), { v: 1, metric: "sales", period: p }), ...(v.profit && v.costs ? [o(s.t("o_profit"), { v: 1, metric: "profit", period: p })] : [])]; }
      case "WHICH_DATE": return u.periods.slice(0, 3).map((p) => { const r = rangeOf(p, view.observedAt, bookOf(view).clock); return o(r.from === r.to ? s.day(r.from) : `${s.day(r.from)} – ${s.day(r.to)}`, full(per(p))); });
      case "WHAT_ABOUT_IT": { const who = u.products ? { products: u.products } : { group: u.group }; return [o(s.t("o_stock"), { v: 1, metric: "stock", ...who }), o(s.t("o_sales"), { v: 1, metric: "itemSales", period: "today", ...who }), o(s.t("o_forecast"), { v: 1, metric: "forecastItem", days: 7, ...who })]; }
      case "WHAT_ABOUT_DATE": { const p = u.period ?? "today"; return [o(s.t("o_sales"), { v: 1, metric: "sales", period: p }), o(s.t("o_money"), { v: 1, metric: "collections", period: p }), ...(v.profit && v.costs ? [o(s.t("o_profit"), { v: 1, metric: "profit", period: p })] : [])]; }
      default: return [];
    }
  }
}

/** Optional helper for unusual wording. `send(text)` is supplied by the app and
 *  may call a language service. Only a small checked question may come back:
 *  no numbers, no SQL, no code, no records go out. Late or odd replies are dropped. */
export function onlineHelper(send, { timeoutMs = 4000 } = {}) {
  return {
    async propose(text) {
      let timer;
      const late = new Promise((_, no) => { timer = setTimeout(() => no(Error("timeout")), timeoutMs); });
      try {
        const r = await Promise.race([send(String(text).slice(0, 400)), late]), q = typeof r === "string" ? JSON.parse(r) : r;
        return checkQuery(q) ? null : q;
      } catch { return null; } finally { clearTimeout(timer); }
    },
  };
}
