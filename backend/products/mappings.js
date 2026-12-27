// Which product a shop says a barcode is. Links are an append-only list of
// events, so a correction never erases history. Pure: no storage here.
//
// Every event names the events it replaces (`parents`). Two phones that both
// link a code without knowing about each other leave two unreplaced events, and
// that is a conflict. Clocks and arrival order never decide a winner.
import { validKey } from "./normalize.js";

const text = (v) => typeof v === "string" && v.length > 0 && v.length <= 200;
/** null when fine, otherwise why an event must not be stored. */
export function eventProblem(e, shopId) {
  if (!e || typeof e !== "object") return "MALFORMED_EVENT";
  if (e.shopId !== shopId) return "OTHER_SHOP";
  if (!text(e.shopId) || !text(e.eventId) || !validKey(e.key))
    return "MALFORMED_EVENT";
  if (
    !Array.isArray(e.parents) ||
    !e.parents.every(text) ||
    e.parents.includes(e.eventId)
  )
    return "MALFORMED_EVENT";
  if (e.type === "UNLINK") return null;
  if (e.type !== "LINK" || !text(e.productId) || !text(e.product?.name))
    return "MALFORMED_EVENT";
  if (!["confirmed", "unverified"].includes(e.verificationStatus))
    return "MALFORMED_EVENT";
  return null;
}

/** Same product and same variant? A different flavour is a different link. */
export const sameItem = (a, b) =>
  a.productId === b.productId && (a.variantId ?? null) === (b.variantId ?? null);

/** Current meaning of one barcode in one shop, from all its events. */
export function mappingView(events) {
  const replaced = new Set(events.flatMap((e) => e.parents));
  const heads = events
    .filter((e) => !replaced.has(e.eventId))
    .sort((a, b) => (a.eventId < b.eventId ? -1 : 1));
  const view = {
    status: "none",
    version: events.length,
    heads: heads.map((h) => h.eventId),
    link: null,
    options: [],
  };
  if (!events.length) return view;
  const links = heads.filter((h) => h.type === "LINK");
  for (const l of links)
    if (!view.options.some((o) => sameItem(o, l))) view.options.push(l);
  // Heads that disagree, or a damaged history where everything is replaced.
  if (
    !heads.length ||
    view.options.length > 1 ||
    (links.length && links.length < heads.length)
  )
    return { ...view, status: "conflict" };
  if (!links.length) return { ...view, status: "removed" };
  const link =
    links.find((l) => l.verificationStatus === "confirmed") ?? links[0];
  return { ...view, status: "active", link };
}

export const sameHeads = (a, b) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** One flat record per barcode, for display, export or the app's own ledger. */
export function mappingRecord(events) {
  const v = mappingView(events),
    last = v.link ?? v.options[0] ?? events.at(-1);
  if (!last) return null;
  const times = events.map((e) => e.createdAt).sort();
  return {
    shopId: last.shopId,
    productId: v.link?.productId ?? null,
    variantId: v.link?.variantId ?? null,
    rawBarcode: last.rawBarcode ?? null,
    barcodeFormat: last.barcodeFormat ?? null,
    normalizedGTIN: last.key.startsWith("gtin:") ? last.key.slice(5) : null,
    productName: v.link?.product.name ?? null,
    brand: v.link?.product.brand ?? null,
    variant: v.link?.product.variant ?? null,
    packSize: v.link?.product.packSize ?? null,
    packUnit: v.link?.product.packUnit ?? null,
    source: v.link?.source ?? null,
    verificationStatus: v.link?.verificationStatus ?? null,
    mappingVersion: v.version,
    createdAt: times[0],
    updatedAt: times.at(-1),
    confirmedBy: v.link?.confirmedBy ?? null,
    active: v.status === "active",
    conflictStatus: v.status === "conflict" ? "unresolved" : "none",
  };
}
