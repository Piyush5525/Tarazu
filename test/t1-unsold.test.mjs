// Not sold, slow, new, sold out, past its date, thrown away: six different things.
// Regression tests, written before the fix. Not a measure of accuracy on new questions.
import assert from "node:assert/strict";
import test from "node:test";
import { ShopReader } from "../backend/shop/contract.js";
import { CHECKED_NOW, EXPECTED, checkedSnapshot } from "../backend/shop/checked-shop.js";
import { bookOf } from "../backend/shop/figures.js";
import { report } from "../backend/shop/reports.js";
import { Outlook } from "../backend/forecast/outlook.js";
import { Tara } from "../backend/tara/tara.js";
import { understand } from "../backend/tara/understand.js";
import { fakeModel } from "./insight-helpers.mjs";

const reader = (role = "owner", changes) => new ShopReader({ viewer: async () => ({ id: role, role, changes }), read: async () => checkedSnapshot() });
const tara = (role, changes) => new Tara({ reader: reader(role, changes), shopId: "checked", model: fakeModel });
const { view } = await reader().open("checked"), clock = bookOf(view).clock;
const see = (q, last) => understand(q, { view, now: CHECKED_NOW, clock, last }), kind = (q, last) => { const r = see(q, last); return r.kind === "query" ? r.query.metric : r.kind + ":" + (r.ask ?? r.what ?? r.why); };
const all = (metric, list) => { const wrong = list.filter((q) => kind(q) !== metric).map((q) => `${q} => ${kind(q)}`); assert.deepEqual(wrong, []); };

test("the reported mistake: goods nobody buys are not waste", () => {
  assert.equal(kind("kaunsi cheez pade pade sad rahi hai koi nahi leta"), "dead");
});
test("no sale at all, in four ways of writing", () => all("dead", [
  "Which items did not sell this month?", "What hasn't sold this week?", "Which products have not been sold?", "Which items had no sales last week?", "Show me unsold stock", "What has been lying around with nobody buying it?", "Which products never sold in december?", "What stock is just gathering dust?", "Which goods had zero sales this month?",
  "इस महीने कौन सा सामान नहीं बिका?", "कौन सा माल पड़ा पड़ा सड़ रहा है, कोई नहीं लेता", "किस सामान की बिक्री बिल्कुल नहीं हुई?", "कौन सी चीज़ 20 दिन से नहीं बिकी?", "कौन सा माल बहुत दिन से पड़ा है?", "बिना बिका माल दिखाओ",
  "kaunsa maal bahut din se pada hai", "is hafte kya kya nahi bika", "kis cheez ki sale bilkul nahi hui", "jo samaan koi nahi kharidta wo batao", "kaunsa saman ek bhi nahi bika", "bina bika maal dikhao", "konsi cheez kharab ho rahi hai kyunki koi nahi leta",
  "kaunse products unsold hain", "is month kaunsa item sell nahi hua", "dead stock dikhao", "kaunsa stock move nahi ho raha",
]));
test("slow is not the same as unsold", () => all("slow", ["Which items are slow moving?", "slow moving stock dikhao", "What is selling slowly?", "Which product sold the least this month?", "सबसे कम क्या बिकता है?", "कौन सा सामान धीरे बिक रहा है?", "kaunsa maal dheere dheere bik raha hai", "sabse kam kya bika is mahine", "slow selling items batao"]));
test("thrown away or written off", () => all("waste", ["How much stock did we write off this month?", "What was thrown away this month?", "Which items were discarded?", "is mahine kitna maal phenka", "इस महीने कितना माल फेंका?", "kitna maal kharab hua is mahine", "How much expired stock did we throw away?", "kitna expired maal phenka is mahine", "Total waste this month"]));
test("past its date and still in the shop", () => {
  for (const q of ["Which expired items are still in the shop?", "kaunsa expired maal abhi bhi rakha hai", "कौन सा एक्सपायर माल अभी भी रखा है?", "kya kya expire ho gaya hai", "Which products are already expired?"]) assert.deepEqual([kind(q), see(q).query?.part], ["expiry", "past"], q);
});
test("not in the shop at that time", () => all("stockouts", ["Which items were out of stock last month?", "pichhle mahine kya kya khatam tha", "पिछले महीने कौन सा सामान खत्म था?", "Which products were unavailable this month?", "is mahine kaunsa item out of stock raha"]));
test("two meanings at once are asked about, never guessed", () => {
  for (const q of ["Which unsold goods did we throw away?", "kaunsa maal pada pada sad raha hai", "कौन सा माल सड़ रहा है?", "jo nahi bika aur phenka wo kitna hai"]) assert.equal(kind(q), "ask:UNSOLD_OR_WASTE", q);
});
test("the time asked about is used, and the usual one is shown", async () => {
  const p = (q) => see(q).query?.period;
  assert.equal(p("What hasn't sold this week?"), "thisWeek"); assert.equal(p("jo 60 din se nahi bika"), "last60"); assert.equal(p("Which items had no sales last week?"), "lastWeek");
  assert.equal(kind("kal kya nahi bika"), "dead"); assert.equal(p("kal kya nahi bika"), "yesterday");
  for (const q of ["Which items are unsold?", "कौन सा सामान नहीं बिक रहा?", "kya nahi bik raha"]) assert.match((await tara().ask(q)).text, /27 (Nov|नव)[^]*26 (Dec|दिस)/, q);
});
test("each kind of product is in its own list, and can be in two", async () => {
  const a = await tara().ask("Which items are unsold?");
  assert.deepEqual([...a.figures.dead].sort(), EXPECTED.unsold);
  assert.deepEqual(a.figures.notCounted, { new: EXPECTED.notCounted.new, empty: EXPECTED.notCounted.empty, past: EXPECTED.notCounted.past, unclear: [] });
  const text = [a.text, ...a.lines].join("\n");
  assert.match(text, /Butter[^\n]*past/i); assert.match(text, /new[^\n]*Shampoo/i); assert.match(text, /empty[^\n]*Noodles/i); assert.match(text, /date[^\n]*Juice/i);
  assert.doesNotMatch(text, /waste|thrown|written off/i); // nothing is called waste because it did not sell
  const past = await tara().ask("Which expired items are still in the shop?"); assert.deepEqual([...past.figures.past].sort(), [...EXPECTED.past].sort());
});
test("slow goods had a sale; goods without one are named apart", async () => {
  const a = await tara().ask("Which product sold the least?");
  assert.deepEqual(a.figures.slow, EXPECTED.slow); assert.match(a.lines.join("\n"), /no sale[^\n]*Candle/i);
});
test("waste is only what someone wrote off", async () => {
  const a = await tara().ask("What was thrown away this month?");
  assert.deepEqual([a.figures.entries, a.figures.cost], [EXPECTED.waste.entries, EXPECTED.waste.cost]);
  assert.equal((await tara().ask("What was thrown away this week?")).figures.entries, 0); // though candle did not sell
});
test("empty shelf in a past period", async () => {
  const a = await tara().ask("Which items were out of stock in the last 30 days?");
  assert.deepEqual(a.figures.emptyDays, EXPECTED.emptyDays);
});
test("one named product: did it sell, and if not, why it is or is not counted", async () => {
  const t = tara(), one = async (q) => { const a = await t.ask(q); return [a.query?.metric, a.query?.products?.[0], [a.text, ...a.lines].join(" ")]; };
  let [m, p, text] = await one("candle nahi bik rahi kya"); assert.deepEqual([m, p], ["dead", "candle"]); assert.match(text, /15 piece/); assert.doesNotMatch(text, /Butter|Shampoo/);
  [m, p, text] = await one("Is shampoo not selling?"); assert.deepEqual([m, p], ["dead", "shampoo"]); assert.match(text, /new/i); assert.doesNotMatch(text, /Candle/);
  [m, p, text] = await one("Is tea not selling?"); assert.deepEqual([m, p], ["dead", "tea"]); assert.match(text, /6 packets/);
});
test("a group is really used, not dropped", async () => {
  const a = await tara().ask("sabse zyada bikne wala dairy item is mahine"); assert.equal(a.query.group, "dairy"); assert.deepEqual(a.figures.top, ["milk"]);
});
test("Tara and the monthly report name the same unsold goods", () => {
  const r = report(view, new Outlook(view, fakeModel), "month"); assert.deepEqual(r.dead.map((x) => x.productId).sort(), EXPECTED.unsold);
  assert.ok(r.movers.slowUnits.every((x) => x.sold > 0)); assert.deepEqual(r.stockouts, [{ productId: "milk", days: 6 + 12 }, { productId: "noodles", days: 22 }]); // milk: 1 to 7 and 13 to 24 December; noodles: 1 to 23; both without the 3rd
});
test("follow-ups keep the subject and change the time", async () => {
  const t = tara(), q = async (x) => (await t.ask(x)).query;
  assert.equal((await q("is mahine kya nahi bika")).metric, "dead"); assert.deepEqual(await q("aur pichhle hafte?"), { v: 1, metric: "dead", period: "lastWeek" });
  assert.equal((await q("aur kya phenka?")).metric, "waste"); assert.equal((await q("aur candle ka stock?")).metric, "stock");
});
test("a person without the rights gets no list built from half the records", async () => {
  for (const c of [{ sales: false }, { inventory: false }]) for (const q of ["Which items are unsold?", "Which product sold the least?"]) assert.equal((await tara("helper", c).ask(q)).kind, "notAllowed", q);
  assert.doesNotMatch(JSON.stringify(await tara("helper").ask("What was thrown away this month?")), /₹|130/);
});
test("orders to throw away or write off are refused; questions about it are not", () => {
  for (const q of ["write off 5 milk", "discard 5 milk", "5 doodh phenk do", "throw away the butter"]) assert.match(kind(q), /^refuse/, q);
  assert.equal(kind("show me what we wrote off this month"), "waste");
});
test("never bent the other way: dues, money, forecasts and comparisons", async () => {
  const t = () => tara(), f = async (q) => (await t().ask(q));
  for (const q of ["How much of the old dues came back this week?", "इस हफ्ते कितना उधार वापस मिला?", "is hafte kitna udhaar wapas mila"]) { const a = await f(q); assert.equal(a.query?.metric, "repaid", q); assert.equal(a.figures.repaid, EXPECTED.thisWeek.repaid, q); }
  for (const q of ["How much do customers still owe me?", "कुल कितना उधार बाकी है?", "kitna udhaar baki hai"]) { const a = await f(q); assert.equal(a.query?.metric, "outstanding", q); assert.equal(a.figures.outstanding, EXPECTED.dues.total, q); }
  for (const q of ["How much did I sell today?", "आज कितनी बिक्री हुई?", "aaj kitni sale hui", "aaj ki total sale kya hai"]) { const a = await f(q); assert.equal(a.query?.metric, "sales", q); assert.equal(a.figures.net, EXPECTED.today.net, q); assert.equal(a.compare, undefined); }
  for (const q of ["How much will I sell today in total?", "आज कुल कितनी बिक्री होगी?", "aaj total kitni sale hogi"]) assert.equal(kind(q), "forecastToday", q);
  for (const q of ["Compare this week's sales with last week", "इस हफ्ते की बिक्री की तुलना पिछले हफ्ते से करो", "is hafte ki sale pichhle hafte se compare karo"]) { const a = await f(q); assert.deepEqual([a.query?.metric, a.figures?.net, a.compare?.paise], ["sales", EXPECTED.thisWeek.net, EXPECTED.lastWeek.net], q); }
  const c = await f("Compare dues paid back this week with last week"); assert.deepEqual([c.query?.metric, c.compare?.paise], ["repaid", 0]);
  const talk = t(); await talk.ask("How much did I sell today?"); const d = await talk.ask("Compare with yesterday"); assert.deepEqual([d.figures.net, d.compare.paise], [28000, 15000]);
  assert.match((await f("Compare unsold items this week and last week")).lines.join(" "), /one period/);
});
test("found while trying other wordings", async () => {
  const f = async (q) => tara().ask(q), m = async (q) => { const a = await f(q); return a.query?.metric ?? a.kind; };
  for (const q of ["Which items are not being bought by anyone?", "What did nobody purchase this week?"]) assert.equal(await m(q), "dead", q);
  assert.equal(await m("List the items that are out of stock"), "shelf");
  for (const q of ["kisne udhaar nahi chukaya", "Who has not paid their dues?", "किसने उधार नहीं चुकाया?"]) assert.equal(await m(q), "outstanding", q);
  assert.deepEqual((await f("sales since 1 december")).query.period, { from: "2026-12-01", to: "2026-12-26" }); assert.equal((await f("sales since 1 december")).figures.net, EXPECTED.thisMonth.net);
  assert.deepEqual((await f("Which products have had no sale since november?")).query.period, { from: "2026-11-01", to: "2026-12-26" });
  assert.deepEqual((await f("sales in november")).query.period, { from: "2026-11-01", to: "2026-11-30" });
  assert.equal((await f("without discount sales today")).ask, "UNKNOWN_WORD"); // half of a question is never dropped
  for (const q of ["kis din sale nahi hui", "which day had no sale", "kaunsi cheez khatam nahi hui"]) assert.equal((await f(q)).kind, "unknown", q);
  const s = await f("Which items are finished?"); assert.deepEqual([...s.figures.out].sort(), EXPECTED.finished); assert.match(s.lines.join("\n"), /past[^\n]*Juice \(6 bottles\)[^\n]*Butter \(5 packets\)/);
});
