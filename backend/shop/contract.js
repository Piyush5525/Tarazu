// The one read-only door between the shop's books and Tara and the reports.
// Types and field notes: contract.d.ts. The app writes an adapter; nothing here
// can write to the books.
import { isDay } from "./time.js";

export const SCHEMA = "tarazu.shop-read/1";
export const UNITS = ["pc", "g", "ml"];
const isInt = Number.isSafeInteger, WAYS = ["cash", "upi", "unknown"];
const RIGHTS = ["sales", "money", "inventory", "balances", "costs", "profit", "export"];
/** Same defaults as the earlier app: a helper sees no cost, no profit, no export. */
export const rightsOf = (role, changes = {}) => Object.fromEntries(RIGHTS.map((r) => [r, role === "owner" ? true : role === "helper" ? changes[r] ?? !["costs", "profit", "export"].includes(r) : false]));

/** List of problems. Empty: may be used. */
export function validateSnapshot(s) {
  const bad = [], no = (ok, text) => ok || bad.push(text);
  if (s?.schema !== SCHEMA) return ["schema is not " + SCHEMA];
  no(typeof s.shop?.id === "string" && s.shop.id, "shop.id");
  no(typeof s.shop?.practice === "boolean", "shop.practice must say whether this is a practice shop");
  try { new Intl.DateTimeFormat("en", { timeZone: s.shop.zone }); } catch { bad.push("shop.zone"); }
  no(isInt(s.shop?.dayStartMinutes) && s.shop.dayStartMinutes >= 0 && s.shop.dayStartMinutes < 1440, "shop.dayStartMinutes");
  no(isInt(s.observedAt), "observedAt");
  no(s.sync && Array.isArray(s.sync.devices) && Array.isArray(s.sync.gaps), "sync");
  for (const k of ["products", "batches", "stock", "facts", "dues"]) if (!Array.isArray(s[k])) return [...bad, k + " is not a list"];
  const ids = new Set();
  for (const p of s.products) {
    no(p.id && !ids.has(p.id), "product id " + p.id); ids.add(p.id);
    no(p.name && UNITS.includes(p.unit), "product " + p.id + " name or unit");
  }
  const known = (id, where) => no(ids.has(id), where + ": unknown product " + id), money = (n, where) => no(isInt(n) && n >= 0, where + ": amount " + n);
  const cost = (n, where) => no(n === null || n === undefined || (isInt(n) && n >= 0), where + ": cost " + n);
  for (const b of s.batches) {
    known(b.productId, "batch " + b.id); no(isInt(b.qty), "batch qty " + b.id); cost(b.costPaise, "batch " + b.id);
    if (b.date) no(["day", "month"].includes(b.date.exact) && isDay(b.date.exact === "month" ? b.date.value + "-01" : b.date.value) && ["expiry", "best_before"].includes(b.date.kind), "batch date " + b.id);
  }
  for (const x of s.stock) { known(x.productId, "stock"); no(x.onHand === null || isInt(x.onHand), "stock onHand " + x.productId); }
  for (const f of s.facts) {
    const w = f.type + " " + f.id;
    no(typeof f.id === "string" && f.id && isInt(f.at), w + ": id or time");
    if (f.type === "sale") {
      no(f.lines?.length > 0, w + ": no lines");
      let net = 0;
      for (const l of f.lines ?? []) { known(l.productId, w); no(isInt(l.qty) && l.qty > 0, w + ": qty"); money(l.amountPaise, w); money(l.discountPaise ?? 0, w); cost(l.costPaise, w); net += l.amountPaise - (l.discountPaise ?? 0); }
      let paid = f.creditPaise ?? 0;
      for (const p of f.payments ?? []) { no(WAYS.includes(p.way), w + ": way " + p.way); money(p.paise, w); paid += p.paise; }
      money(f.creditPaise ?? 0, w); no(paid === net, `${w}: paid and credit ${paid} differ from the bill ${net}`);
    } else if (f.type === "return") {
      no(typeof f.saleId === "string", w + ": saleId");
      let net = 0;
      for (const l of f.lines ?? []) { known(l.productId, w); no(isInt(l.qty) && l.qty > 0, w + ": qty"); money(l.amountPaise, w); cost(l.costPaise, w); no(typeof l.restocked === "boolean", w + ": restocked"); net += l.amountPaise; }
      let back = f.creditCutPaise ?? 0;
      for (const p of f.refunds ?? []) { no(WAYS.includes(p.way), w + ": way"); money(p.paise, w); back += p.paise; }
      no(back === net, `${w}: refund ${back} differs from the goods ${net}`);
    } else if (f.type === "repayment") { money(f.paise, w); no(WAYS.includes(f.way), w + ": way"); }
    else if (f.type === "credit") money(f.paise, w);
    else if (f.type === "receipt") { known(f.productId, w); no(isInt(f.qty) && f.qty > 0, w + ": qty"); cost(f.costPaise, w); }
    else if (f.type === "adjust") { known(f.productId, w); no(isInt(f.qty) && f.qty !== 0, w + ": qty"); no(["expired", "damaged", "lost", "count", "other"].includes(f.why), w + ": why"); cost(f.costPaise, w); }
    else if (f.type === "cancel") no(typeof f.targetId === "string", w + ": targetId");
    else bad.push("unknown fact type " + f.type);
    if (bad.length > 20) return bad;
  }
  return bad;
}

/** Takes out everything this person may not see, before anything is counted,
 *  shown, kept or spoken. What is taken out is gone, not hidden. */
export function restrict(snapshot, viewer) {
  const can = rightsOf(viewer.role, viewer.changes), copy = structuredClone(snapshot);
  if (!can.costs || !can.profit) {
    for (const f of copy.facts) { if ("costPaise" in f) delete f.costPaise; for (const l of f.lines ?? []) delete l.costPaise; }
    for (const b of copy.batches) delete b.costPaise;
  }
  if (!can.balances) { copy.dues = []; for (const f of copy.facts) delete f.customerId; copy.facts = copy.facts.filter((f) => f.type !== "credit"); }
  if (!can.inventory) { copy.stock = []; copy.batches = []; copy.facts = copy.facts.filter((f) => !["receipt", "adjust"].includes(f.type)); }
  if (!can.sales) copy.facts = copy.facts.filter((f) => ["receipt", "adjust"].includes(f.type));
  copy.viewer = { id: viewer.id, role: viewer.role, can };
  return copy;
}

/** Wraps the app's adapter. Refuses broken data and answers for the wrong shop. */
export class ShopReader {
  #adapter;
  constructor(adapter) { this.#adapter = adapter; }
  async open(shopId) {
    const viewer = await this.#adapter.viewer(shopId);
    if (!viewer || !["owner", "helper"].includes(viewer.role)) return { ok: false, code: "NOT_ALLOWED" };
    const s = await this.#adapter.read(shopId);
    if (s?.shop?.id !== shopId) return { ok: false, code: "WRONG_SHOP" };
    const problems = validateSnapshot(s);
    if (problems.length) return { ok: false, code: "BAD_DATA", problems };
    return { ok: true, view: restrict(s, viewer) };
  }
}
