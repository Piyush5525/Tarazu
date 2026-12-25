// The object the scanner hands to the app. Types are in contract.d.ts, the
// explanation in docs/HANDOFF.md. validateCandidate() is the runtime check.
export const SCHEMA_VERSION = 1;
export const STATUSES = [
  "LINKED",
  "SUGGESTED",
  "UNKNOWN",
  "SHOP_LABEL",
  "CONFLICT",
  "INVALID",
  "AMBIGUOUS",
];
export const SOURCES = ["shop_link", "shop_import", "public_catalogue", "none"];
/** Never known from a barcode. Always null, so nobody can mistake a guess for a fact. */
export const NEVER_KNOWN = [
  "mrpPaise",
  "sellingPricePaise",
  "manufacturingDate",
  "expiryDate",
  "batchNumber",
];
export const WARNINGS = [
  "COMPARE_DIGITS",
  "LABEL_LOOKS_LIKE_DAMAGED_BARCODE",
  "CATALOGUE_NAME_DIFFERS",
  "CATALOGUE_BRAND_DIFFERS",
  "CATALOGUE_PACK_SIZE_DIFFERS",
  "NOT_IN_CATALOGUE",
  "NAME_CANNOT_BE_COMPARED",
  "CATALOGUE_UNAVAILABLE",
  "LINK_WAS_REMOVED",
  "ITEM_NOT_AVAILABLE",
];
/** On a LINKED result these must be ticked before the item is used. */
export const MUST_CHECK = [
  "COMPARE_DIGITS",
  "LABEL_LOOKS_LIKE_DAMAGED_BARCODE",
  "CATALOGUE_NAME_DIFFERS",
  "CATALOGUE_BRAND_DIFFERS",
  "CATALOGUE_PACK_SIZE_DIFFERS",
];

const textOrNull = (v) => v === null || typeof v === "string";
const OPTION = {
  productId: textOrNull,
  variantId: textOrNull,
  productName: textOrNull,
  brand: textOrNull,
  variant: textOrNull,
  packSize: (v) => v === null || (Number.isFinite(v) && v > 0),
  unit: textOrNull,
};
const FIELDS = {
  schemaVersion: (v) => v === SCHEMA_VERSION,
  attemptId: (v) => typeof v === "string" && v !== "",
  revision: (v) => Number.isSafeInteger(v) && v >= 1,
  shopId: (v) => typeof v === "string" && v !== "",
  rawBarcode: textOrNull,
  format: textOrNull,
  normalizedGTIN: (v) => v === null || /^\d{14}$/.test(v),
  lookupStatus: (v) => STATUSES.includes(v),
  ...OPTION,
  category: textOrNull,
  ...Object.fromEntries(NEVER_KNOWN.map((k) => [k, (v) => v === null])),
  source: (v) => SOURCES.includes(v),
  requiresConfirmation: (v) => v === true,
  warnings: (v) => Array.isArray(v) && v.every((w) => WARNINGS.includes(w)),
  reason: (v) => typeof v === "string" && /^[A-Z_]+$/.test(v),
  options: (v) =>
    Array.isArray(v) &&
    v.every((o) => Object.entries(OPTION).every(([k, ok]) => ok(o?.[k]))),
};
/** Problems found, or an empty list. */
export function validateCandidate(c) {
  if (!c || typeof c !== "object") return ["not an object"];
  const problems = Object.entries(FIELDS)
    .filter(([k, ok]) => !(k in c) || !ok(c[k]))
    .map(([k]) => k);
  for (const k of Object.keys(c)) if (!(k in FIELDS)) problems.push("extra " + k);
  // Only a confirmed shop link names a product.
  if ((c.lookupStatus === "LINKED") !== (typeof c.productId === "string"))
    problems.push("productId only with LINKED");
  if (c.lookupStatus === "LINKED" && c.source !== "shop_link")
    problems.push("LINKED needs source shop_link");
  return problems;
}
