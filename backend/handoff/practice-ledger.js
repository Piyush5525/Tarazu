// TEST DOUBLE. Stands in for the teammate's app to try out the scanner's
// hand-off. Fictional shops only. Not a ledger to build on: the real one, its
// screens, bills and sync belong to the app.
//
// The rules it holds the scanner to:
// - A scan alone changes nothing. Only a confirmed draft sells.
// - A delivery repeated with the same id counts once. Two different ids are two
//   purchases, however alike they are. Nothing is compared by product or time.
import { validateCandidate } from "../../.lab/v2.mjs";

const no = (code, more) => ({ ok: false, code, ...more });

export class PracticeLedger {
  #disk;
  /** disk: any Map. Give the same one again to simulate a restart. */
  constructor(shopId, disk = new Map()) {
    this.shopId = shopId;
    this.#disk = disk;
    if (!disk.has("events")) disk.set("events", "[]");
    if (!disk.has("draft")) disk.set("draft", JSON.stringify({ id: null, lines: [], seen: [] }));
  }
  #get = (k) => JSON.parse(this.#disk.get(k));
  #set = (k, v) => this.#disk.set(k, JSON.stringify(v));
  get events() {
    return this.#get("events");
  }
  get draft() {
    return this.#get("draft");
  }
  /** Used for our own events and for those from another phone. */
  receiveEvent(event) {
    const events = this.events, had = events.find((e) => e.id === event.id);
    if (event.shopId !== this.shopId) return no("OTHER_SHOP");
    if (had) return JSON.stringify(had) === JSON.stringify(event) ? { ok: true, repeated: true } : no("ID_USED_FOR_SOMETHING_ELSE");
    this.#set("events", [...events, event]);
    return { ok: true };
  }
  stockIn({ id, productId, batchId, quantity, mrpPaise = null }) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return no("QUANTITY_NEEDED");
    return this.receiveEvent({ id, shopId: this.shopId, type: "STOCK_IN", productId, batchId, quantity, mrpPaise });
  }
  batches(productId) {
    const out = new Map(), events = this.events; // may have arrived in any order
    for (const e of events)
      if (e.type === "STOCK_IN" && e.productId === productId) {
        const b = out.get(e.batchId) ?? { batchId: e.batchId, mrpPaise: e.mrpPaise, quantity: 0 };
        b.quantity += e.quantity;
        out.set(e.batchId, b);
      }
    for (const e of events)
      if (e.type === "SALE")
        for (const l of e.lines) if (l.productId === productId && out.has(l.batchId)) out.get(l.batchId).quantity -= l.quantity;
    return [...out.values()];
  }
  stock = (productId) => this.batches(productId).reduce((s, b) => s + b.quantity, 0);
  sold = (productId) => this.events.filter((e) => e.type === "SALE").flatMap((e) => e.lines).filter((l) => l.productId === productId).reduce((s, l) => s + l.quantity, 0);

  #change(work) {
    const d = this.draft, r = work(d);
    if (r.ok) this.#set("draft", d);
    return r;
  }
  /** The scanner's hand-off becomes one unit in the draft. */
  take(handoff, newId) {
    if (validateCandidate(handoff.candidate).length) return no("BROKEN_CANDIDATE");
    if (handoff.candidate.shopId !== this.shopId) return no("OTHER_SHOP");
    return this.#change((d) => {
      if (d.seen.includes(handoff.handoffId)) return { ok: true, repeated: true };
      // Two batches with different prices: the barcode cannot say which it is.
      const choices = this.batches(handoff.item.productId).filter((b) => b.quantity > 0), prices = new Set(choices.map((b) => b.mrpPaise));
      d.id ??= newId();
      d.seen.push(handoff.handoffId);
      d.lines.push({ handoffId: handoff.handoffId, productId: handoff.item.productId, quantity: 1, batchId: choices.length === 1 ? choices[0].batchId : null, askBatch: prices.size > 1 });
      return { ok: true, askBatch: prices.size > 1 };
    });
  }
  #line = (d, id) => d.lines.find((l) => l.handoffId === id);
  setQuantity(handoffId, quantity) {
    return this.#change((d) => {
      const l = this.#line(d, handoffId);
      if (!l) return no("NOT_IN_DRAFT");
      if (!Number.isSafeInteger(quantity) || quantity < 0) return no("QUANTITY_NEEDED");
      if (quantity) l.quantity = quantity;
      else d.lines = d.lines.filter((x) => x !== l);
      return { ok: true };
    });
  }
  chooseBatch(handoffId, batchId) {
    return this.#change((d) => {
      const l = this.#line(d, handoffId);
      if (!l || !this.batches(l.productId).some((b) => b.batchId === batchId)) return no("NO_SUCH_BATCH");
      l.batchId = batchId;
      return { ok: true };
    });
  }
  /** The scanner took an item back because its link was wrong. */
  withdraw = (handoffId) => this.setQuantity(handoffId, 0);
  cancel() {
    this.#set("draft", { id: null, lines: [], seen: [] });
  }
  confirm(draftId) {
    const sale = this.events.find((e) => e.id === draftId);
    if (sale) return { ok: true, repeated: true, sale }; // double tap, or after a restart
    const d = this.draft;
    if (!draftId || d.id !== draftId || !d.lines.length) return no("NOTHING_TO_CONFIRM");
    const ask = d.lines.filter((l) => l.askBatch && !l.batchId);
    if (ask.length) return no("WHICH_BATCH", { handoffIds: ask.map((l) => l.handoffId) });
    const event = { id: d.id, shopId: this.shopId, type: "SALE", lines: d.lines.map(({ productId, quantity, batchId }) => ({ productId, quantity, batchId })) };
    this.receiveEvent(event);
    this.cancel();
    return { ok: true, sale: event };
  }
}
