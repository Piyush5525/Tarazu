// What one accepted barcode means for one shop. Pure and deterministic: the
// same evidence always gives the same answer, and doubt never picks a product.
import { namesAgree } from "../../.reference/shared/core/shop/name-check.ts";
import { NEVER_KNOWN, SCHEMA_VERSION } from "./contract.js";

const BASE = { g: ["g", 1], kg: ["g", 1000], ml: ["ml", 1], l: ["ml", 1000] };
/** true, false, or null when either size is missing. */
function sameSize(a, b) {
  const x = a.packSize && BASE[a.unit?.toLowerCase()],
    y = b.packSize && BASE[b.unit?.toLowerCase()];
  if (!x || !y) return null;
  return (
    x[0] === y[0] && Math.abs(a.packSize * x[1] - b.packSize * y[1]) < 1e-6
  );
}
const fits = (name, other) =>
  namesAgree({ name, aliases: [] }, { brand: "", ...other });

/** How a shop's item compares with the public entry for the same barcode. */
export function compareWithCatalogue(item, listed, catalogueState) {
  if (!listed)
    return [
      catalogueState === "ready" ? "NOT_IN_CATALOGUE" : "CATALOGUE_UNAVAILABLE",
    ];
  const out = [];
  const name = [item.brand, item.productName, item.variant]
    .filter(Boolean)
    .join(" ");
  const agree = fits(name, {
    name: listed.productName,
    brand: listed.brand ?? "",
  });
  if (agree === "no") out.push("CATALOGUE_NAME_DIFFERS");
  if (agree === "unknown") out.push("NAME_CANNOT_BE_COMPARED");
  // One shared word is weak ("Red Label", "Red Bull"), so brands count too.
  if (
    agree === "yes" &&
    item.brand &&
    listed.brand &&
    fits(item.brand, { name: listed.brand }) === "no" &&
    fits(item.brand, { name: listed.productName }) === "no"
  )
    out.push("CATALOGUE_BRAND_DIFFERS");
  if (sameSize(item, listed) === false) out.push("CATALOGUE_PACK_SIZE_DIFFERS");
  return out;
}

export const itemOf = (p) => ({
  productId: p.productId ?? null,
  variantId: p.variantId ?? null,
  productName: p.name ?? null,
  brand: p.brand ?? null,
  variant: p.variant ?? null,
  packSize: p.packSize ?? null,
  unit: p.packUnit ?? null,
});
const NOTHING = { ...itemOf({}), category: null };

/**
 * identity:  from identify(), or null when several codes were seen
 * view:      mappingView() of this barcode in this shop
 * linked:    the shop's current record of the linked product, or null
 * listed:    the public entry for exactly this number, or null
 */
export function decide({
  attemptId,
  revision,
  shopId,
  identity,
  view = null,
  linked = null,
  listed = null,
  catalogueState = "missing",
}) {
  const answer = (lookupStatus, reason, more = {}) => ({
    schemaVersion: SCHEMA_VERSION,
    attemptId,
    revision,
    shopId,
    rawBarcode: identity?.rawBarcode ?? null,
    format: identity?.format ?? null,
    normalizedGTIN: identity?.gtin14 ?? null,
    lookupStatus,
    ...NOTHING,
    ...Object.fromEntries(NEVER_KNOWN.map((k) => [k, null])),
    source: "none",
    requiresConfirmation: true,
    warnings: [],
    reason,
    options: [],
    ...more,
  });
  if (!identity) return answer("AMBIGUOUS", "SEVERAL_BARCODES_IN_VIEW");
  if (!identity.ok) return answer("INVALID", identity.reason);

  const warnings = [];
  if (identity.compareDigits) warnings.push("COMPARE_DIGITS");
  if (identity.suspectLabel) warnings.push("LABEL_LOOKS_LIKE_DAMAGED_BARCODE");

  // Conflicts first: a saved link is never returned past an unresolved one.
  const options = (view?.options ?? []).map((o) =>
    itemOf({ ...o.product, productId: o.productId, variantId: o.variantId }),
  );
  if (view?.status === "conflict")
    return answer("CONFLICT", "LINKED_TO_DIFFERENT_ITEMS", { warnings, options });

  if (view?.status === "active") {
    if (!linked || linked.active === false)
      warnings.push("ITEM_NOT_AVAILABLE");
    else if (view.link.verificationStatus !== "confirmed")
      return answer("SUGGESTED", "IMPORTED_LINK_NOT_CONFIRMED", {
        warnings,
        source: "shop_import",
        options,
      });
    else {
      const item = itemOf({ ...linked, variantId: view.link.variantId });
      if (!identity.shopNumber && listed)
        warnings.push(...compareWithCatalogue(item, listed, catalogueState));
      return answer("LINKED", "CONFIRMED_SHOP_LINK", {
        ...item,
        source: "shop_link",
        warnings,
      });
    }
  }
  if (view?.status === "removed") warnings.push("LINK_WAS_REMOVED");
  if (identity.shopNumber)
    return answer("SHOP_LABEL", "NUMBER_BELONGS_TO_THIS_SHOP", { warnings });
  if (listed) {
    const { gtin14: _, ...facts } = listed;
    return answer("SUGGESTED", "PUBLIC_NAME_NOT_CONFIRMED", {
      ...facts,
      source: "public_catalogue",
      warnings,
    });
  }
  if (catalogueState !== "ready") warnings.push("CATALOGUE_UNAVAILABLE");
  return answer("UNKNOWN", "NO_VERIFIED_MAPPING", { warnings });
}
