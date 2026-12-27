// T1.2: what customers bought, how many bills, which products sold, and what
// Tara cannot know. The first list holds the 23 questions of the phone test of
// 28 December 2026. They are KNOWN questions now: passing them proves only that
// those mistakes are gone, not how Tara does on new ones.
import assert from "node:assert/strict";
import test from "node:test";
import { ShopReader } from "../backend/shop/contract.js";
import { CHECKED_NOW, checkedSnapshot } from "../backend/shop/checked-shop.js";
import { purchases, repaidBy } from "../backend/shop/figures.js";
import { PracticeAdapter } from "../backend/shop/practice.js";
import { LANGS } from "../backend/tara/say.js";
import { Tara, answer } from "../backend/tara/tara.js";
import { checkQuery } from "../backend/tara/understand.js";
import { Outlook } from "../backend/forecast/outlook.js";
import { fakeModel } from "./insight-helpers.mjs";

const reader = (role = "owner", changes, change = (s) => s) => new ShopReader({ viewer: async () => ({ id: role, role, changes }), read: async () => change(checkedSnapshot()) });
const tara = (...a) => new Tara({ reader: reader(...a), shopId: "checked", model: fakeModel });
const ask = async (q, t = tara()) => { let a; for (const x of [q].flat()) a = await t.ask(x); return a; };
const says = (a) => a.kind === "answer" ? a.query.metric : a.kind === "ask" ? "ask:" + a.ask : a.kind;
const all = { from: "2026-11-01", to: "2026-12-26", until: CHECKED_NOW };

test("the 23 known questions of the phone test", async () => {
  const outside = /not in the shop's records|दुकान के रिकॉर्ड में नहीं/, want = [
    ["How much is done", "unknown"], ["How much these medhe are there in the stock", "ask:UNKNOWN_WORD"],
    ["What asha bought", "bought", 12000], ["What did we sell to asha today", "bought", 0], ["What products we sell to asha today", "bought", 0], ["What ravi bought?", "bought", 10000], ["Ravi ne kitne rupees ki kharidi ki?", "bought", 10000], ["What amount of item in rupees did ravi bought?", "bought", 10000],
    ["Who bought more Ravi or Asha?", "buyers"], ["What products are sold today", "soldList", 28000], ["What is total profit of today", "profit"], ["Biscuit kitne h stock me", "stock"], ["Esi kya cheez h jo hume mangwani chaiye", "reorder"],
    ["What is the total sell of this week", "sales", 78000], ["What I need to order jo mera profit badha de", "reorder"], ["I want to know kya order karne se mera aur profit hoga", "reorder"], ["What is the cost of buying", "unknown"],
    ["कितना सेल हुआ ह", "sales", 28000], ["कितना प्रॉफिट हुआ ह आज", "profit"], ["क्या हमे कुछ मंगवाना चाहिए", "reorder"], ["पिछले 10 दिन में कितना सेल हुआ", "sales", 93000], ["क्या आप बता सकते हो कि बाहर मौसम कैसा है", "unknown"], ["आज कितने ग्राहक आए दुकान में", "bills"]];
  assert.equal(want.length, 23);
  for (const [q, m, net] of want) { const a = await ask(q); assert.equal(says(a), m, q); if (net !== undefined) assert.equal(a.figures.net, net, q); if (/मौसम/.test(q)) assert.match(a.text, outside); if (/profit badha|aur profit/.test(q)) assert.match(a.text, /vaada nahi/); }
  assert.deepEqual((await ask("Who bought more Ravi or Asha?")).figures.buyers, { asha: 12000, ravi: 10000 });
});
test("what a customer owes and what a customer bought are never swapped", async () => {
  for (const q of ["How much does Asha owe?", "Asha ka kitna udhaar hai", "Asha se kitna lena hai", "Asha?", "आशा का कितना बाकी है"]) { const a = await ask(q); assert.equal(says(a), "outstanding", q); assert.equal(a.figures.outstanding, 4000, q); }
  for (const q of ["what did Asha buy", "Asha ne kya kharida", "आशा ने क्या खरीदा", "Asha ko kya becha", "aasha ne kitne ka samaan liya", "show Asha's purchases"]) { const a = await ask(q); assert.equal(says(a), "bought", q); assert.deepEqual(a.figures, { net: 12000, units: { pickle: 2 } }, q); }
  for (const q of ["how much did Asha pay back", "Asha ne kitne paise diye", "Asha ne kitna wapas kiya"]) { const a = await ask(q); assert.equal(says(a), "repaid", q); assert.equal(a.figures.repaid, 8000, q); }
  assert.deepEqual((await ask("who owes more, Asha or Ravi")).figures.outstanding, { ravi: 10000, asha: 4000 });
  assert.equal((await ask(["What did Asha buy", "and Ravi?"])).figures.net, 10000);
  // a figure for the whole shop is never given as if it were one customer's
  for (const q of ["profit from Asha", "what will Asha buy tomorrow", "what did Asha not buy", "how much did Asha buy on credit"]) assert.equal(says(await ask(q)), "unknown", q);
});
test("an unknown customer is asked about, and unnamed bills are mentioned", async () => {
  assert.equal(says(await ask("what did Suresh buy")), "ask:UNKNOWN_WORD");
  assert.match((await ask("what did Asha buy this month")).lines.at(-1), /Bills without a name in this time: 13\./);
});
test("purchases: cancelled bills, returns and discounts, counted a second way", async () => {
  const add = (s) => { const base = { payments: [], creditPaise: 0 }, line = (qty, amount, discount = 0) => [{ productId: "tea", qty, amountPaise: amount, discountPaise: discount, costPaise: null }];
    s.facts.push({ id: "n1", type: "sale", at: Date.parse("2026-12-24T10:00:00+05:30"), customerId: "asha", lines: line(3, 30000, 1500), ...base, creditPaise: 28500 }, { id: "n2", type: "sale", at: Date.parse("2026-12-24T11:00:00+05:30"), customerId: "asha", lines: line(9, 90000), ...base, creditPaise: 90000 }, { id: "n3", type: "cancel", at: Date.parse("2026-12-24T11:05:00+05:30"), targetId: "n2" },
      { id: "n4", type: "return", at: Date.parse("2026-12-25T11:00:00+05:30"), saleId: "n1", lines: [{ productId: "tea", qty: 1, amountPaise: 9500, costPaise: null, restocked: true }], refunds: [], creditCutPaise: 9500 }); return s; };
  const a = await ask("what did Asha buy", tara("owner", undefined, add));
  assert.deepEqual(a.figures, { net: 12000 + 28500 - 9500, units: { pickle: 2, tea: 2 } });
  // the bigger practice shop, with plain filters
  const { view } = await new ShopReader(new PracticeAdapter({ now: () => Date.parse("2026-12-25T19:30:00+05:30") })).open("practice"), gone = new Set(view.facts.filter((f) => f.type === "cancel").map((f) => f.targetId)), live = view.facts.filter((f) => !gone.has(f.id) && !gone.has(f.saleId)), r = { from: "2000-01-01", to: "2026-12-25", until: view.observedAt }, got = purchases(view, r);
  for (const d of view.dues) {
    const own = live.filter((f) => f.type === "sale" && f.customerId === d.customerId), ids = new Set(own.map((f) => f.id)), add2 = (l, f) => l.reduce((s, x) => s + x.lines.reduce((t, y) => t + f(y), 0), 0);
    assert.equal(got.people.find((p) => p.customerId === d.customerId)?.netPaise ?? 0, add2(own, (l) => l.amountPaise - (l.discountPaise ?? 0)) - add2(live.filter((f) => f.type === "return" && ids.has(f.saleId)), (l) => l.amountPaise), d.name);
    assert.equal(repaidBy(view, r, d.customerId).paise, live.filter((f) => f.type === "repayment" && f.customerId === d.customerId).reduce((s, f) => s + f.paise, 0), d.name);
  }
});
test("which products sold: a list, while totals and best sellers stay what they were", async () => {
  for (const q of ["what products sold today", "aaj kya kya bika", "aaj kaunsa maal bika", "आज कौन कौन सा सामान बिका", "what did we sell today", "what did customers buy today"]) { const a = await ask(q); assert.equal(says(a), "soldList", q); assert.deepEqual(a.figures.products, ["milk", "tea", "biscuit"], q); }
  const y = await ask("kal kaun kaun si cheez biki thi"); assert.deepEqual([y.query.period, y.figures.products], ["yesterday", ["milk", "biscuit"]]);
  for (const [q, m] of Object.entries({ "What are my sales today": "sales", "aaj kya sale hui": "sales", "aaj kitna maal bika": "sales", "is mahine pichle mahine se zyada bika kya": "sales", "which product sold most today": "top", "what do customers buy most": "top", "which products did not sell this month": "dead", "how much tea was bought today": "itemSales", "kaun sa maal kharidna chahiye": "reorder" })) assert.equal(says(await ask(q)), m, q);
  assert.equal(says(await ask("what did I buy this week")), "unknown"); // the shop's own buying is not sales, and not a suggestion
});
test("how many customers came: bills, with the limit said aloud", async () => {
  for (const [q, n] of Object.entries({ "how many customers came today": 3, "kitne grahak aaye aaj": 3, "aaj kitne bill bane": 3, "how many bills yesterday": 2, "kitne log aaye the kal": 2, "how many customers bought tea today": 1 })) { const a = await ask(q); assert.equal(says(a), "bills", q); assert.equal(a.figures.bills, n, q); assert.match(a.lines.at(-1), /not counted|nahi gine/, q); }
  for (const q of ["how many customers will come tomorrow", "kitne grahak kal aayenge", "how many new customers today"]) assert.equal(says(await ask(q)), "unknown", q);
  assert.equal(says(await ask("how many customers owe me")), "outstanding");
  assert.equal(says(await ask("bill bana do")), "refuse");
});
test("outside the shop: said plainly, but never hidden inside a shop question", async () => {
  for (const q of ["how is the weather", "will it rain tomorrow", "mausam kaisa hai", "आज मौसम कैसा है", "cricket ka score"]) assert.match((await ask(q)).text, /not in the shop's records|record mein nahi|रिकॉर्ड में नहीं/, q);
  assert.equal(says(await ask("barish ki wajah se sale kam hui kya")), "ask:UNKNOWN_WORD");
});
test("ordering for more profit is advice without a promise; an order stays refused", async () => {
  for (const q of ["what should I order to earn more", "zyada munafa ke liye kya mangwana chahiye", "ज्यादा मुनाफे के लिए क्या मंगवाऊं"]) { const a = await ask(q); assert.deepEqual([says(a), a.query.aim], ["reorder", "profit"], q); assert.match(a.text, /cannot promise|vaada nahi|वादा नहीं/, q); }
  for (const q of ["order 20 biscuit for more profit", "order kar do jisse profit badhe", "mangwa kr do biscuit", "10 biscuit add kr do", "increase the price to earn more", "Asha ke 200 likh do", "Ravi ka bill bana do"]) assert.equal(says(await ask(q)), "refuse", q);
});
test("words spelt as they sound are read, goods the shop does not keep are still asked about", async () => {
  for (const [q, m] of Object.entries({ "kitney biscuit bache h": "stock", "क्या हमे कुछ मंगवाना चाहिए": "reorder", "कितनि बिक्री हुई ह": "sales", "esi kaunsi cheez mangvani chahiye": "reorder" })) assert.equal(says(await ask(q)), m, q);
  for (const g of ["gud", "tel", "dahi", "aam", "roti", "cheeni", "daal", "mooli", "गुड़", "तेल", "दही", "चीनी", "मूंग", "केला", "सेब", "लीची"]) for (const q of [`${g} kitna bacha hai`, `aaj ${g} kitna bika`, `${g} का स्टॉक`]) assert.notEqual(says(await ask(q)), "stock", q), assert.ok(!["sales", "soldList", "itemSales", "shelf"].includes(says(await ask(q))), q);
});
test("someone without the right sees no customer, no name and no amount", async () => {
  const no = () => tara("helper", { balances: false });
  for (const q of ["what did Asha buy", "who bought the most", "who bought more Ravi or Asha", "how much did Asha pay back"]) { const a = await ask(q, no()); assert.notEqual(a.kind, "answer", q); assert.doesNotMatch(JSON.stringify(a), /₹|practice/, q); }
  const { view } = await reader("helper", { balances: false }).open("checked");
  assert.equal(purchases(view, all), null); assert.equal(repaidBy(view, all, "asha").paise, 0);
  for (const q of [{ v: 1, metric: "bought", customerId: "asha" }, { v: 1, metric: "buyers" }, { v: 1, metric: "bought", customerId: "nobody" }]) assert.notEqual(answer(view, new Outlook(view, fakeModel), q, "en").kind, "answer");
});
test("checked questions: the new fields are gated, every language has words, nothing is written", async () => {
  for (const q of [{ v: 1, metric: "buyers", customers: ["a"] }, { v: 1, metric: "buyers", customers: "asha" }, { v: 1, metric: "reorder", aim: "rich" }, { v: 1, metric: "bought", customerId: 5 }]) assert.ok(checkQuery(q), JSON.stringify(q));
  const { view } = await reader().open("checked"), before = JSON.stringify(view), o = new Outlook(view, fakeModel);
  for (const l of LANGS) for (const q of [{ metric: "soldList", period: "today" }, { metric: "soldList", period: { from: "2026-11-02", to: "2026-11-02" } }, { metric: "bills", period: "today", compare: "yesterday" }, { metric: "bought", customerId: "asha" }, { metric: "bought", customerId: "asha", period: "thisWeek", compare: "lastWeek" }, { metric: "buyers" }, { metric: "buyers", customers: ["asha", "ravi"], period: "yesterday" }, { metric: "repaid", customerId: "asha" }, { metric: "outstanding", customers: ["asha", "ravi"] }, { metric: "reorder", aim: "profit" }]) {
    assert.equal(checkQuery({ v: 1, ...q }), null); const a = answer(view, o, { v: 1, ...q }, l); assert.equal(a.kind, "answer"); assert.doesNotMatch(a.text + a.lines.join(), /undefined|NaN|\{/);
  }
  assert.equal(JSON.stringify(view), before);
  assert.equal(answer(view, o, { v: 1, metric: "bought", customerId: "nobody" }, "en").kind, "unknown");
  assert.equal(answer(view, o, { v: 1, metric: "bought" }, "en").kind, "unknown");
});
