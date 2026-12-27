// Checks a ShopReadAdapter against the fictional checked shop, through the same
// ShopReader for Tara and for the reports. Products are matched by name, so the
// app may give them its own ids. It only reads. Results hold no shop records
// beyond the fictional ones.
import { bookOf, dataState, expiring, figures, outstanding, stockOf, waste } from "./figures.js";
import { CHECKED_NOW, EXPECTED, checkedSnapshot } from "./checked-shop.js";
import { ShopReader } from "./contract.js";
import { emptyDays, report, shelf, unsold } from "./reports.js";
import { period } from "./time.js";
import { Outlook } from "../forecast/outlook.js";
import { Tara } from "../tara/tara.js";

const money = (f) => ({ gross: f.grossPaise, returns: f.returnsPaise, net: f.netPaise, cashIn: f.cash.receivedPaise, cashBack: f.cash.refundedPaise, upiIn: f.upi.receivedPaise, credit: f.creditSalesPaise, repaid: f.repaidPaise, profit: f.profit?.grossProfitPaise, profitUnknown: f.profit?.unknownNetPaise });
/** openShop({ fixture, person, now }) -> ShopReadAdapter, with an own `shopId` if the app chose one. */
export async function checkAdapter(openShop) {
  const out = [], fixture = checkedSnapshot(), short = new Map(fixture.products.map((p) => [p.name, p.id]));
  const same = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); out.push({ name, ok, ...(!ok && { got, want }) }); };
  const part = async (name, run) => { try { await run(); } catch (e) { out.push({ name, ok: false, got: "error: " + (e?.message ?? e), want: "no error" }); } };
  const open = async (person) => { const a = await openShop({ fixture: checkedSnapshot(), person, now: CHECKED_NOW }); return { a, id: a.shopId ?? fixture.shop.id, reader: new ShopReader(a) }; };
  const refused = async (reader, id) => { try { return !(await reader.open(id)).ok; } catch { return true; } };

  let owner, view;
  await part("the owner can open the shop and the records are well formed", async () => {
    owner = await open({ id: "o", role: "owner" }); const r = await owner.reader.open(owner.id);
    same("the owner can open the shop and the records are well formed", r.ok ? "yes" : [r.code, ...(r.problems ?? [])], "yes"); view = r.view;
  });
  if (!view) return out;
  const name = (id) => short.get(view.products.find((p) => p.id === id)?.name) ?? "unknown product " + id, names = (l) => l.map((x) => name(x.productId ?? x)).sort(), look = new Outlook(view, null), clock = bookOf(view).clock, span = (k) => period(k, view.observedAt, clock);
  same("the time of reading is the time given", view.observedAt, CHECKED_NOW);
  same("the shop is marked as practice", view.shop.practice, true);
  same("all ten products are there", names(view.products.map((p) => p.id)), [...short.values()].sort());
  for (const k of ["today", "yesterday", "thisWeek", "lastWeek", "thisMonth", "lastMonth"]) await part("money: " + k, () => { const g = money(figures(view, span(k))); for (const f of Object.keys(EXPECTED[k])) same(`${k}: ${f}`, g[f], EXPECTED[k][f]); });
  await part("stock and dates", () => {
    same("stock that can be sold", Object.fromEntries(view.products.map((p) => [name(p.id), stockOf(view, p.id).usable]).sort()), Object.fromEntries(Object.entries(EXPECTED.usable).sort()));
    const s = shelf(view), e = expiring(view, 7); same("finished", names(s.out), [...EXPECTED.finished].sort()); same("running low", names(s.low), EXPECTED.low);
    same("past its date, still in the shop", names(e.past), ["butter", "juice"]); same("expires within 7 days", names(e.soon), ["milk"]); same("date not known", names(e.undated), EXPECTED.noDate);
    const u = unsold(view, look, span("last30")); same("not sold, though in stock", names(u.unsold), EXPECTED.unsold); same("no sale, but new", names(u.new), EXPECTED.notCounted.new); same("no sale, shelf empty", names(u.empty), EXPECTED.notCounted.empty); same("no sale, only past-date goods", names(u.past), EXPECTED.notCounted.past);
    same("days with an empty shelf", Object.fromEntries(emptyDays(view, look, span("last30")).map((x) => [name(x.productId), x.days]).sort()), Object.fromEntries(Object.entries(EXPECTED.emptyDays).sort()));
    const w = waste(view, span("thisMonth")); same("written off this month", names([...new Set(w.rows.map((r) => r.productId))]), EXPECTED.waste.products);
  });
  await part("dues", () => { const d = outstanding(view); same("dues in total", d.totalPaise, EXPECTED.dues.total); same("dues per customer", d.list.map((x) => x.paise).sort((a, b) => a - b), [EXPECTED.dues.asha, EXPECTED.dues.ravi]); });
  await part("incomplete records", () => { same("3 December is marked as a day without records", view.sync.gaps, fixture.sync.gaps); same("the helper's phone is known to be late", dataState(view).lateDevices.length, 1); });

  await part("Tara and the report use the same records", async () => {
    const tara = new Tara({ reader: owner.reader, shopId: owner.id, model: null, lang: "en" }), r = report(view, look, "week"), m = report(view, look, "month"), ask = async (q) => (await tara.ask(q));
    const s = await ask("How much did I sell this week?"); same("Tara: sales this week", s.figures?.net, EXPECTED.thisWeek.net); same("report: sales this week", r.now.netPaise, EXPECTED.thisWeek.net);
    same("Tara: dues now", (await ask("How much do customers owe me?")).figures?.outstanding, EXPECTED.dues.total); same("report: dues now", r.dues.totalPaise, EXPECTED.dues.total);
    same("Tara: dues paid back this week", (await ask("How much of the old dues was paid back this week?")).figures?.repaid, EXPECTED.thisWeek.repaid);
    same("Tara: not sold", names((await ask("Which items did not sell in the last 30 days?")).figures?.dead ?? []), EXPECTED.unsold); same("report: not sold", names(m.dead), EXPECTED.unsold);
    const p = await ask("What was my profit this week?"); same("Tara says that a cost is unknown", /₹60/.test([p.text, ...p.lines, ...p.notes].join(" ")), true); same("the report warns that a cost is unknown", r.warnings.find((x) => x.code === "COST_UNKNOWN")?.netPaise, 6000);
    same("Tara says that the helper's sales may be missing", /missing/.test([s.text, ...s.lines, ...s.notes].join(" ")), true); same("the report warns about the late phone and the missing day", ["LATE_DEVICES", "MISSING_DAYS"].filter((c) => m.warnings.some((x) => x.code === c)), ["LATE_DEVICES", "MISSING_DAYS"]);
    same("Tara refuses to change anything", (await ask("add 10 biscuit")).kind, "refuse");
  });
  await part("a helper", async () => {
    const h = await open({ id: "h", role: "helper" }), v = await h.reader.open(h.id); same("a helper can open the shop", v.ok, true); if (!v.ok) return;
    same("a helper gets no cost, no profit, no export", [v.view.viewer.can.costs, v.view.viewer.can.profit, v.view.viewer.can.export, /costPaise/.test(JSON.stringify(v.view))], [false, false, false, false]);
    const tara = new Tara({ reader: h.reader, shopId: h.id, model: null, lang: "en" }); same("Tara gives a helper no profit", (await tara.ask("What was my profit this week?")).kind, "notAllowed");
    same("a helper sees the same sales", figures(v.view, span("today")).netPaise, EXPECTED.today.net);
    const n = await open({ id: "h2", role: "helper", changes: { balances: false } }), w = await n.reader.open(n.id); same("a helper without dues gets no customer", w.ok && w.view.dues.length === 0 && !/customerId/.test(JSON.stringify(w.view.facts)), true);
  });
  await part("the wrong person or shop", async () => {
    const none = await open(null); same("nobody signed in: refused", await refused(none.reader, none.id), true);
    same("another shop: refused", await refused(owner.reader, "some-other-shop"), true);
  });
  await part("only reading", async () => {
    const a = await owner.a.read(owner.id), b = await owner.a.read(owner.id); same("reading twice gives the same records", JSON.stringify(a) === JSON.stringify(b), true);
    same("the adapter offers no way to write", Object.keys(owner.a).filter((k) => !["viewer", "read", "shopId"].includes(k)), []);
  });
  return out;
}
