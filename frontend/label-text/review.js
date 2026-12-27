// EXPERIMENT. What a person decided about a label draft, and which batch it
// belongs to. Returns plain proposals. Nothing is stored anywhere.
import { FIELDS } from "../../backend/labels/parse.js";

/**
 * decisions: { mrpPaise: { accept: true } | { value } | { unknown: true }, … }
 * Every field that shows something must be decided. Nothing is taken over
 * because the person overlooked it.
 */
export function review(draft, decisions, { quantity }) {
  const open = FIELDS.filter((f) => draft.fields[f].state !== "missing" && !decisions[f]);
  if (open.length) return { ok: false, code: "DECIDE_FIRST", fields: open };
  if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, code: "QUANTITY_NEEDED" };
  const values = {}, basis = {};
  for (const f of FIELDS) {
    const d = decisions[f], field = draft.fields[f];
    if (d?.accept && field.state !== "read") return { ok: false, code: "CHOOSE_A_VALUE", fields: [f] };
    values[f] = d?.accept ? field.value : (d?.value ?? null);
    basis[f] = d?.accept ? "printed, confirmed by a person" : d?.value !== undefined ? "entered by a person" : "unknown";
  }
  return { ok: true, stockIn: { quantity, ...values, basis, purchaseCostPaise: null, sellingPricePaise: null, saved: false } };
}

/**
 * One retail barcode is on many batches. `known` are the batches of this item.
 *   existing  all printed facts agree
 *   new       some printed fact differs
 *   ask       too little is known to tell
 * A batch is never changed here.
 */
export function matchBatch(known, item) {
  const facts = ["lot", "mrpPaise", "expiry", "bestBefore", "manufactured", "packedOn"];
  const text = (v) => (v === null || v === undefined ? null : JSON.stringify(v));
  const maybe = known.filter((b) => facts.every((f) => text(b[f]) === null || text(item[f]) === null || text(b[f]) === text(item[f])));
  if (!maybe.length) return { result: "new" };
  const full = maybe.filter((b) => facts.every((f) => text(b[f]) === text(item[f])) && item.lot);
  if (maybe.length === 1 && full.length === 1) return { result: "existing", batchId: full[0].batchId };
  return { result: "ask", batchIds: maybe.map((b) => b.batchId) };
}
