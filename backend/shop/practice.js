// FICTIONAL SHOPS for the labs and tests. Not a ledger to build on: the real one
// belongs to the app. Nothing in here is a real sale, person or price.
import { SCHEMA } from "./contract.js";
import { checkedSnapshot } from "./checked-shop.js";
import { addDays, dayOf, startOf, weekday } from "./time.js";

export const CLOCK = { zone: "Asia/Kolkata", dayStartMinutes: 0 };
const HOUR = 3600000;

/** Writes down practice facts in order and keeps count of the shelf for them. */
class Notebook {
  constructor(id, name, products) { this.id = id; this.name = name; this.products = products; this.facts = []; this.batches = []; this.dues = new Map(); this.people = new Map(); this.n = 0; }
  key = (t) => `${this.id}-${t}${++this.n}`;
  left = (pid) => this.batches.reduce((s, b) => s + (b.productId === pid && b.status !== "quarantined" ? b.qty : 0), 0);
  receive(at, pid, qty, cost, date = null, more = {}) {
    const b = { id: this.key("b"), productId: pid, qty, got: qty, cost, date, status: "available", ...more };
    this.batches.push(b);
    this.facts.push({ id: this.key("in"), type: "receipt", at, productId: pid, qty, costPaise: cost, batchId: b.id });
    return b;
  }
  #take(pid, qty, today) {
    const last = (b) => (b.date ? b.date.value + (b.date.exact === "month" ? "-31" : "") : "9999"), out = [];
    for (const b of this.batches.filter((b) => b.productId === pid && b.qty > 0 && b.status === "available" && last(b) >= today).sort((a, z) => (last(a) < last(z) ? -1 : 1))) {
      const q = Math.min(b.qty, qty); if (!q) break;
      b.qty -= q; qty -= q; out.push([b, q]);
    }
    return { short: qty, cost: out.some(([b]) => b.cost == null) ? null : out.reduce((s, [b, q]) => s + Math.round((b.cost * q) / b.got), 0) };
  }
  /** lines: [productId, qty, paise, discount] */
  sell(at, lines, pay, who) {
    const rows = lines.map(([productId, qty, amountPaise, discountPaise = 0]) => { const t = this.#take(productId, qty, dayOf(at, CLOCK)); if (t.short) throw Error("Practice shelf is empty: " + productId); return { productId, qty, amountPaise, discountPaise, costPaise: t.cost }; });
    const net = rows.reduce((s, l) => s + l.amountPaise - l.discountPaise, 0), f = { id: this.key("s"), type: "sale", at, lines: rows, payments: pay === "credit" ? [] : [{ way: pay, paise: net }], creditPaise: pay === "credit" ? net : 0 };
    if (who) { f.customerId = who; if (pay === "credit") this.dues.set(who, (this.dues.get(who) ?? 0) + net); }
    this.facts.push(f);
    return f;
  }
  giveBack(at, sale, pid, qty, way, restocked = true) {
    const l = sale.lines.find((l) => l.productId === pid), paise = Math.round(((l.amountPaise - l.discountPaise) * qty) / l.qty), b = this.batches.find((b) => b.productId === pid);
    if (restocked) b.qty += qty;
    this.facts.push({ id: this.key("r"), type: "return", at, saleId: sale.id, lines: [{ productId: pid, qty, amountPaise: paise, costPaise: l.costPaise === null ? null : Math.round((l.costPaise * qty) / l.qty), restocked }], refunds: way === "credit" ? [] : [{ way, paise }], creditCutPaise: way === "credit" ? paise : 0 });
    if (way === "credit") this.dues.set(sale.customerId, this.dues.get(sale.customerId) - paise);
  }
  repay(at, who, paise, way) { this.dues.set(who, (this.dues.get(who) ?? 0) - paise); this.facts.push({ id: this.key("p"), type: "repayment", at, customerId: who, paise, way }); }
  bin(at, b, why) { this.facts.push({ id: this.key("w"), type: "adjust", at, productId: b.productId, qty: -b.qty, why, costPaise: b.cost == null ? null : Math.round((b.cost * b.qty) / b.got) }); b.qty = 0; }
  snapshot(now, sync = {}, coming = {}) {
    return { schema: SCHEMA, shop: { id: this.id, name: this.name, ...CLOCK, practice: true }, observedAt: now, sync: { lastSuccessAt: now, devices: [], gaps: [], ...sync }, products: this.products,
      batches: this.batches.filter((b) => b.qty > 0).map((b) => ({ id: b.id, productId: b.productId, qty: b.qty, status: b.status, costPaise: b.cost == null ? null : Math.round((b.cost * b.qty) / b.got), date: b.date, ...(b.noDateOnPack && { noDateOnPack: true }) })),
      stock: this.products.map((p) => ({ productId: p.id, onHand: this.batches.reduce((s, b) => s + (b.productId === p.id ? b.qty : 0), 0), reserved: 0, incoming: coming[p.id] ?? 0 })),
      facts: this.facts, dues: [...this.dues].map(([customerId, paise]) => ({ customerId, name: this.people.get(customerId) ?? customerId, paise })) };
  }
}

/** The worked example from the task: 50 in, 4 cash, 3 UPI, 2 on credit, 1 back. */
export function exampleShop(now) {
  const start = startOf(dayOf(now, CLOCK), CLOCK), at = (k) => start + Math.floor(((now - start) * k) / 10);
  const n = new Notebook("example", "Example shop (practice)", [{ id: "namkeen", name: "Practice Namkeen", nameHi: "प्रैक्टिस नमकीन", aliases: ["namkeen", "नमकीन"], unit: "pc", unitLabel: "packet", category: "snack", lowStock: 5 }]);
  n.people.set("c1", "Practice customer");
  n.receive(at(1), "namkeen", 50, 60000);
  n.sell(at(2), [["namkeen", 4, 8000]], "cash");
  const upi = n.sell(at(3), [["namkeen", 3, 6000]], "upi");
  n.sell(at(4), [["namkeen", 2, 4000]], "credit", "c1");
  n.giveBack(at(5), upi, "namkeen", 1, "cash");
  n.repay(at(6), "c1", 1000, "cash");
  return n.snapshot(now);
}

/** Few enough entries to add up on paper. Its records stop on Thursday 24 December 2026, 20:00. */
export const CHECK_NOW = Date.parse("2026-12-24T20:00:00+05:30");
export function checkShop() {
  const at = (d, h = 11) => Date.parse(`2026-${d}T${h}:00:00+05:30`);
  const n = new Notebook("check", "Paper-check shop (practice)", [
    { id: "soap", name: "Practice Soap", nameHi: "प्रैक्टिस साबुन", aliases: ["soap", "sabun", "साबुन"], unit: "pc", unitLabel: "piece", category: "soap", lowStock: 5, since: "2026-11-01" },
    { id: "tea", name: "Practice Tea", nameHi: "प्रैक्टिस चाय", aliases: ["tea", "chai", "chai patti", "चाय", "चाय पत्ती"], unit: "pc", unitLabel: "packet", category: "tea", lowStock: 5, since: "2026-11-01" },
    { id: "mixture", name: "Practice Mixture", nameHi: "प्रैक्टिस मिक्सचर", aliases: ["mixture", "मिक्सचर"], unit: "pc", unitLabel: "packet", category: "snack", lowStock: 2, since: "2026-11-01" }]);
  n.people.set("c1", "Practice customer");
  n.receive(at("11-01"), "soap", 50, 100000); n.receive(at("11-01"), "tea", 20, 100000); n.receive(at("11-01"), "mixture", 10, null);
  n.sell(at("11-10"), [["soap", 10, 30000]], "cash"); n.sell(at("11-20"), [["tea", 2, 14000]], "upi"); n.sell(at("11-28"), [["soap", 5, 15000]], "cash");
  n.sell(at("12-03"), [["soap", 8, 24000]], "cash"); n.sell(at("12-10"), [["tea", 3, 21000]], "upi");
  n.sell(at("12-15"), [["soap", 4, 12000]], "cash"); n.sell(at("12-16"), [["tea", 1, 7000]], "credit", "c1"); n.sell(at("12-19"), [["soap", 2, 6000]], "cash");
  const monday = n.sell(at("12-21"), [["soap", 6, 18000]], "cash");
  n.sell(at("12-22"), [["tea", 2, 14000, 1000]], "upi"); n.sell(at("12-23"), [["mixture", 3, 12000]], "cash");
  n.giveBack(at("12-24", 12), monday, "soap", 1, "cash"); n.sell(at("12-24", 13), [["soap", 1, 3000]], "upi");
  return n.snapshot(CHECK_NOW);
}

// id, name, Hindi, aliases, category, size, unit label, price in rupees, cost, usual sales a day, shelf life, delivery days, carton
const GOODS = `maggi70|Maggi Masala 70 g|मैगी मसाला|maggi,maggie,megi,magi,मैगी|noodles|70 g|packet|14|12|14|240|2|24
maggi140|Maggi Masala 140 g|मैगी मसाला|maggi,maggie,megi,magi,मैगी|noodles|140 g|packet|28|24|4|240|2|24
parle80|Parle-G 80 g|पारले जी|parle g,parleg,parle,पारले,पारले जी|biscuit|80 g|packet|10|8.5|16|180|1|24
parle250|Parle-G 250 g|पारले जी|parle g,parleg,parle,पारले,पारले जी|biscuit|250 g|packet|30|26|4|180|1|12
goodday|Good Day Cashew 75 g|गुड डे काजू|good day,goodday,गुड डे|biscuit|75 g|packet|20|17|6|180|2|12
monaco|Monaco 75 g|मोनाको|monaco,मोनाको|biscuit|75 g|packet|15|12.5|3|180|3|12
redbull|Red Bull 250 ml|रेड बुल|red bull,redbull,रेड बुल,रेडबुल|cold drink|250 ml|can|125|104|2.2|365|3|6
redbullsf|Red Bull Sugarfree 250 ml|रेड बुल शुगरफ्री|red bull sugarfree,redbull sugarfree,sugar free red bull,रेड बुल शुगरफ्री|cold drink|250 ml|can|125|106|0.5|365|3|6
coke750|Coca-Cola 750 ml|कोका कोला|coke,coca cola,cola,कोक,कोका कोला|cold drink|750 ml|bottle|45|38|7|120|2|12
thumsup|Thums Up 750 ml|थम्स अप|thums up,thumbs up,थम्स अप|cold drink|750 ml|bottle|45|38|5|120|2|12
milk|Amul Taaza Milk 500 ml|अमूल दूध|milk,doodh,dudh,amul milk,दूध|dairy|500 ml|packet|28|26|24|3|1|12
curd|Amul Curd 400 g|अमूल दही|curd,dahi,दही|dairy|400 g|packet|35|31|6|9|1|6
bread|Britannia Bread 400 g|ब्रेड|bread,double roti,ब्रेड|bakery|400 g|packet|45|38|8|5|1|6
eggs|Eggs|अंडे|egg,eggs,anda,ande,अंडा,अंडे|eggs||piece|7|5.8|40|18|2|30
lays|Lay's Magic Masala 52 g|लेज़ मैजिक मसाला|lays,lay's magic masala,lays magic masala,लेज़,लेज|snack|52 g|packet|20|17|9|100|2|24
laysclassic|Lay's Classic Salted 52 g|लेज़ क्लासिक|lays,lays classic,लेज़ क्लासिक|snack|52 g|packet|20|17|4|100|2|24
tedhe|Tedhe Medhe 90 g|टेढ़े मेढ़े|tedhe medhe,tede mede,टेढ़े मेढ़े|snack|90 g|packet|20|16.5|5|100|4|24
bhujia|Haldiram Bhujia 200 g|हल्दीराम भुजिया|bhujia,haldiram,भुजिया|snack|200 g|packet|55||3|150|3|10
atta5|Aashirvaad Atta 5 kg|आशीर्वाद आटा|atta,aata,ashirvad atta,आटा|flour|5 kg|bag|265|240|3|90|2|4
salt|Tata Salt 1 kg|टाटा नमक|salt,namak,tata namak,नमक|grocery|1 kg|packet|28|24.5|4|700|3|25
oil|Fortune Sunflower Oil 1 l|फॉर्च्यून तेल|oil,tel,fortune oil,तेल|grocery|1 l|packet|155|141|3.5|270|3|12
dal|Toor Dal 1 kg|तूर दाल|dal,daal,toor dal,arhar dal,दाल,तूर दाल|grocery|1 kg|packet|165|148|3|270|2|10
rice|Loose Rice|खुला चावल|rice,chawal,chaval,चावल|grocery|loose|g|52|45|4200|365|3|25000
sugar|Loose Sugar|खुली चीनी|sugar,cheeni,chini,shakkar,चीनी|grocery|loose|g|46|41.5|3600|500|3|50000
surf|Surf Excel 500 g|सर्फ एक्सेल|surf,surf excel,सर्फ|washing|500 g|packet|72|63|1.6|900|4|12
lux|Lux Soap 100 g|लक्स साबुन|lux,lux soap,soap,sabun,साबुन,लक्स|soap|100 g|piece|38|32|3|900|4|12
colgate|Colgate 100 g|कोलगेट|colgate,toothpaste,कोलगेट|personal care|100 g|piece|62|53|1.8|700|4|12
tea|Tata Tea Gold 250 g|टाटा चाय|tea,chai,chai patti,tata tea,चाय,चाय पत्ती|tea|250 g|packet|150|131|1.7|360|3|10
polish|Cherry Shoe Polish 40 g|शू पॉलिश|shoe polish,polish,पॉलिश|household|40 g|piece|80|64|0|900|7|6
protein|Protein Bar 40 g|प्रोटीन बार|protein bar,प्रोटीन बार|snack|40 g|piece|60|48|2.5|200||12`.split("\n").map((l) => {
  const [id, name, nameHi, aliases, category, size, unitLabel, price, cost, rate, life, lead, box] = l.split("|"), [n, u] = size.split(" ");
  return { p: { id, name, nameHi, aliases: aliases.split(","), category, unit: unitLabel === "g" ? "g" : "pc", unitLabel: unitLabel === "g" ? "kg" : unitLabel, ...(u && { packSize: +n, packUnit: u }), lowStock: Math.ceil(+rate * 2), leadDays: lead ? +lead : null, reviewDays: 7, caseSize: +box, shelfLifeDays: +life }, price: +price * 100, cost: cost ? +cost * 100 : null, rate: +rate, life: +life };
});

function dice(seed) {
  let a = seed;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (n) => Math.floor(r() * n);
  r.count = (m) => { if (m > 60) return Math.max(0, Math.round(m + Math.sqrt(m) * (r() + r() + r() + r() - 2) * 1.7)); let n = 0, p = Math.exp(-m), s = p, u = r(); while (u > s && n < 400) { n++; p *= m / n; s += p; } return n; };
  return r;
}

/** A busy practice shop with about five months of records up to `now`. */
export function practiceShop(now, { id = "practice", name = "Sharma Kirana (practice)", seed = 7, size = 1, days = 150 } = {}) {
  const today = dayOf(now, CLOCK), first = addDays(today, -days), r = dice(seed), n = new Notebook(id, name, GOODS.map((g) => ({ ...g.p, since: g.p.id === "protein" ? addDays(today, -9) : first })));
  ["Ramesh", "Sunita", "Imran", "Kavita", "Joseph", "Meena"].forEach((c, i) => n.people.set("c" + i, c + " (practice)"));
  const orders = [], recent = new Map(), late = new Map(), gap = [addDays(today, -40), addDays(today, -39)];
  const buy = (at, g, qty, day) => {
    const month = g.life > 200, value = addDays(day, g.life - r.int(Math.ceil(g.life / 4)));
    n.receive(at, g.p.id, qty, g.cost === null ? null : Math.round((g.p.unit === "g" ? (g.cost * qty) / 1000 : g.cost * qty) * (0.98 + r() * 0.04)), g.p.unit === "g" ? null : { kind: g.life > 100 ? "best_before" : "expiry", exact: month ? "month" : "day", value: month ? value.slice(0, 7) : value }, g.p.unit === "g" ? { noDateOnPack: true } : {});
  };
  for (let day = first, k = 0; day <= today; day = addDays(day, 1), k++) {
    const t0 = startOf(day, CLOCK), closed = gap.includes(day), wants = [];
    if (closed) continue;
    for (const o of orders.filter((o) => o.day <= day)) { if (t0 + 7 * HOUR <= now) { buy(t0 + 7 * HOUR, o.g, o.qty, day); orders.splice(orders.indexOf(o), 1); } }
    for (const g of GOODS) {
      const pid = g.p.id;
      if (pid === "protein" && day < addDays(today, -9)) continue;
      if (!n.batches.some((b) => b.productId === pid)) buy(t0 + 6 * HOUR, g, pid === "polish" ? 6 : Math.max(g.p.caseSize, Math.ceil((g.rate * size * 8) / g.p.caseSize) * g.p.caseSize), day);
      for (const b of n.batches) if (b.productId === pid && b.qty > 0 && b.date?.kind === "expiry" && b.date.value < day && day < today) n.bin(t0 + 7.5 * HOUR, b, "expired");
      let want = pid === "polish" ? (k === 20 || k === 45 ? 1 : 0) : r.count(g.rate * size * [0.92, 0.9, 0.95, 0.97, 1.05, 1.15, 1.2][weekday(day)] * (g.p.unit === "g" ? 1 / 250 : 1));
      while (want > 0) { const q = Math.min(want, 1 + r.int(g.rate > 10 ? 4 : 2)); wants.push({ g, q: g.p.unit === "g" ? q * 250 : q, at: t0 + (7.6 + 14 * Math.sqrt(r()) * (0.55 + 0.45 * r())) * HOUR }); want -= q; }
    }
    wants.sort((a, b) => a.at - b.at);
    while (wants.length) {
      const bill = wants.splice(0, 1 + r.int(4)), at = Math.floor(bill[0].at);
      if (at > now) break;
      const lines = new Map();
      for (const { g, q } of bill) { const have = n.batches.reduce((s, b) => s + (b.productId === g.p.id && (!b.date || b.date.exact === "month" || b.date.value >= day) ? b.qty : 0), 0) - (lines.get(g.p.id)?.[1] ?? 0), x = Math.min(q, have); if (x > 0) { const l = lines.get(g.p.id) ?? [g.p.id, 0, 0, 0]; l[1] += x; l[2] = Math.round(g.p.unit === "g" ? (g.price * l[1]) / 1000 : g.price * l[1]); lines.set(g.p.id, l); recent.set(g.p.id, (recent.get(g.p.id) ?? 0) + x); } }
      if (!lines.size) continue;
      const rows = [...lines.values()], u = r();
      if (k % 23 < 3) for (const l of rows) if (l[0] === "goodday") l[3] = 200 * l[1];
      const who = "c" + r.int(6), sale = n.sell(at, rows, u < 0.52 ? "cash" : u < 0.91 ? "upi" : "credit", u >= 0.91 ? who : undefined);
      if (r() < 0.012 && at + HOUR < now) { const l = sale.lines[0]; if (GOODS.find((g) => g.p.id === l.productId).p.unit === "pc") late.set(sale, at + HOUR); }
      for (const [s, back] of late) if (back <= at) { n.giveBack(back, s, s.lines[0].productId, 1, s.creditPaise ? "credit" : r() < 0.8 ? "cash" : "upi", r() < 0.8); late.delete(s); }
      const owe = [...n.dues].find(([, p]) => p > 60000);
      if (owe && r() < 0.05) n.repay(at + 60000, owe[0], Math.round(owe[1] / 2 / 1000) * 1000, r() < 0.6 ? "cash" : "upi");
    }
    if (t0 + 21.8 * HOUR < now) for (const g of GOODS) {
      const pid = g.p.id, rate = (g.rate * size) || 0.05, left = n.batches.reduce((s, b) => s + (b.productId === pid ? b.qty : 0), 0), lead = g.p.leadDays ?? 4;
      if (pid === "polish" || (pid === "monaco" && k > days - 22)) continue; // one item is left to run out
      if (!orders.some((o) => o.g === g) && left <= rate * (lead + (r() < 0.12 ? 0.2 : 1.6))) orders.push({ g, day: addDays(day, lead), qty: Math.max(1, Math.ceil((rate * Math.min(g.life * 0.6, 10)) / g.p.caseSize)) * g.p.caseSize });
    }
  }
  const odd = n.batches.find((b) => b.productId === "coke750" && b.qty > 3);
  if (odd) { odd.qty -= 2; n.batches.push({ ...odd, id: id + "-held", qty: 2, got: odd.got, status: "quarantined" }); }
  const undated = n.batches.filter((b) => b.productId === "bhujia" && b.qty > 0).at(-1);
  if (undated) undated.date = null;
  const coming = {};
  for (const o of orders) coming[o.g.p.id] = (coming[o.g.p.id] ?? 0) + o.qty;
  return n.snapshot(now, { lastSuccessAt: now - 25 * 60000, offline: true, devices: [{ id: "d1", name: "This phone", lastSeenAt: now }, { id: "d2", name: "Helper's phone (practice)", lastSeenAt: now - 3 * HOUR }], gaps: [{ from: gap[0], to: gap[1] }] }, coming);
}

/** Stands in for the app. Read only, fictional. */
export class PracticeAdapter {
  constructor({ now = () => Date.now(), role = "owner", changes } = {}) { this.now = now; this.person = { id: "practice-" + role, role, changes }; this.made = new Map(); }
  shops = [["practice", "Sharma Kirana (practice)"], ["second", "Gupta Store (practice)"], ["example", "Example shop (practice)"], ["check", "Paper-check shop (practice)"], ["checked", "Checked test shop (practice)"], ["empty", "New shop (practice)"]];
  async viewer() { return this.person; }
  async read(shopId) {
    const now = this.now(), k = shopId + Math.floor(now / 60000);
    if (!this.made.has(k)) {
      if (this.made.size > 6) this.made.clear();
      this.made.set(k, shopId === "practice" ? practiceShop(now) : shopId === "second" ? practiceShop(now, { id: "second", name: "Gupta Store (practice)", seed: 99, size: 0.5, days: 100 }) : shopId === "example" ? exampleShop(now) : shopId === "check" ? checkShop() : shopId === "checked" ? checkedSnapshot()
        : shopId === "empty" ? new Notebook("empty", "New shop (practice)", GOODS.slice(0, 5).map((g) => ({ ...g.p, since: dayOf(now, CLOCK) }))).snapshot(now) : null);
    }
    return this.made.get(k);
  }
}
export { Notebook };
