// The adapter check itself: it must pass a right adapter and catch wrong ones.
import assert from "node:assert/strict";
import test from "node:test";
import { checkAdapter } from "../backend/shop/adapter-check.js";
import { EXPECTED, checkedSnapshot } from "../backend/shop/checked-shop.js";
import { openShop } from "../backend/shop/example-adapter.mjs";

const failed = async (open) => (await checkAdapter(open)).filter((x) => !x.ok).map((x) => x.name);
/** A wrong adapter: the right one with one mistake in the records. */
const wrong = (spoil) => async (o) => { const f = structuredClone(o.fixture); spoil(f); return openShop({ ...o, fixture: f }); };

test("the smallest example passes every check", async () => { const all = await checkAdapter(openShop); assert.deepEqual(all.filter((x) => !x.ok), []); assert.ok(all.length > 90, String(all.length)); });
test("own ids for shop and products are fine", async () => {
  const open = async ({ fixture, person }) => { const text = JSON.stringify(fixture), ids = fixture.products.map((p) => p.id), f = JSON.parse(text, (k, v) => ((k === "productId" || k === "id") && ids.includes(v) ? "sku-" + ids.indexOf(v) : v)); f.shop.id = "shop-77"; return { shopId: "shop-77", viewer: async (id) => (id === "shop-77" ? person : null), read: async () => structuredClone(f) }; };
  assert.deepEqual(await failed(open), []);
});
for (const [what, spoil, name] of [
  ["credit counted as cash", (f) => { for (const x of f.facts) if (x.creditPaise) { x.payments = [{ way: "cash", paise: x.creditPaise }]; x.creditPaise = 0; } }, "today: credit"],
  ["a repayment entered as a sale", (f) => { const p = f.facts.find((x) => x.id === "p-2"); Object.assign(p, { type: "sale", lines: [{ productId: "tea", qty: 1, amountPaise: p.paise }], payments: [{ way: "upi", paise: p.paise }] }); }, "today: net"],
  ["a return left out", (f) => { f.facts = f.facts.filter((x) => x.type !== "return"); }, "today: returns"],
  ["an unknown cost given as 0", (f) => { for (const x of f.facts) for (const l of x.lines ?? []) l.costPaise ??= 0; }, "thisWeek: profitUnknown"],
  ["missing days not told", (f) => { f.sync.gaps = []; }, "3 December is marked as a day without records"],
  ["a late phone not told", (f) => { f.sync.devices = []; }, "Tara says that the helper's sales may be missing"],
  ["write-offs left out", (f) => { f.facts = f.facts.filter((x) => x.type !== "adjust"); }, "written off this month"],
  ["rupees in place of paise", (f) => { for (const d of f.dues) d.paise /= 100; }, "dues in total"],
]) test("caught: " + what, async () => assert.ok((await failed(wrong(spoil))).includes(name)));
test("caught: anyone may look, any shop is answered, a write call is offered", async () => {
  const open = async ({ fixture }) => ({ viewer: async () => ({ id: "x", role: "owner" }), read: async (id) => ({ ...structuredClone(fixture), shop: { ...fixture.shop, id } }), addSale() {} }), bad = await failed(open);
  for (const n of ["nobody signed in: refused", "another shop: refused", "a helper gets no cost, no profit, no export", "the adapter offers no way to write"]) assert.ok(bad.includes(n), n);
});
test("the expected answers, counted a second time with plain filters and none of the lab's code", () => {
  const { facts, dues } = checkedSnapshot(), day = (x) => new Date(x.at + 19800000).toISOString().slice(5, 10), add = (l, f) => l.reduce((s, x) => s + f(x), 0), lines = (x) => x.lines;
  for (const [k, a, b] of [["today", "12-26", "12-26"], ["yesterday", "12-25", "12-25"], ["thisWeek", "12-21", "12-26"], ["lastWeek", "12-14", "12-20"], ["thisMonth", "12-01", "12-26"], ["lastMonth", "11-01", "11-30"]]) {
    const of = (t) => facts.filter((x) => x.type === t && day(x) >= a && day(x) <= b), S = of("sale"), R = of("return"), paid = (l, f, w) => add(l, (x) => add(x[f].filter((p) => p.way === w), (p) => p.paise)), L = S.flatMap(lines), back = add(R.flatMap(lines), (l) => l.amountPaise), known = L.filter((l) => l.costPaise !== null), net = (l) => l.amountPaise - l.discountPaise, old = (w) => add(of("repayment").filter((x) => x.way === w), (x) => x.paise); // money received includes old dues paid back
    assert.deepEqual({ gross: add(L, (l) => l.amountPaise), returns: back, net: add(L, net) - back, cashIn: paid(S, "payments", "cash") + old("cash"), cashBack: paid(R, "refunds", "cash"), upiIn: paid(S, "payments", "upi") + old("upi"), credit: add(S, (x) => x.creditPaise), repaid: add(of("repayment"), (x) => x.paise), profit: add(known, (l) => net(l) - l.costPaise) - add(R.flatMap(lines), (l) => l.amountPaise - l.costPaise), profitUnknown: add(L.filter((l) => l.costPaise === null), net) }, EXPECTED[k], k);
  }
  const moved = {}; for (const x of facts) { if (x.type === "receipt" || x.type === "adjust") moved[x.productId] = (moved[x.productId] ?? 0) + x.qty; for (const l of x.lines ?? []) moved[l.productId] = (moved[l.productId] ?? 0) + (x.type === "sale" ? -l.qty : l.qty); }
  assert.deepEqual(moved, { ...EXPECTED.usable, juice: 6, butter: 5 }); // both are past their date, so nothing of them can be sold
  assert.equal(add(facts, (x) => (x.type === "sale" ? x.creditPaise : x.type === "repayment" ? -x.paise : 0)), EXPECTED.dues.total); assert.equal(add(dues, (d) => d.paise), EXPECTED.dues.total);
});
