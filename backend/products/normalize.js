// One barcode reading -> one identity. Reuses the pinned V1 validators; adds
// only what product lookup needs. Identifiers are always strings.
import { readScan } from "../../.reference/shared/core/shop/scan-read.ts";
import {
  normaliseGtin,
  symbologyOf,
  expandUpcE,
} from "../../.reference/shared/core/shop/gtin.ts";

/**
 * Numbers a shop or scale makes up itself mean different things in different
 * shops. The pinned check misses them in 14-digit and 8-digit spellings.
 */
const isShopNumber = (gtin14) =>
  /^0(?:02|04|2\d)/.test(gtin14) || /^000000[02]/.test(gtin14);

/** The line codes V1 reads. Empty = a number without a scanner, as in a sheet. */
const KNOWN = /^(?:|EAN-?13|EAN-?8|UPC-?[AE]|ITF(?:-?14)?|Code-?(?:128|39))$/i;

/**
 * `key` is what links are stored under. Every spelling of one GTIN has the same
 * key, and a shop label can never share a key with a product barcode.
 */
export function identify({ text, format }) {
  const raw = { rawBarcode: String(text ?? ""), format: String(format ?? "") };
  if (!KNOWN.test(raw.format))
    return { ok: false, ...raw, reason: "UNSUPPORTED_FORMAT" };
  const read = readScan({ text: raw.rawBarcode, format: raw.format });
  if (!read) return { ok: false, ...raw, reason: whyInvalid(raw) };
  const gtin14 = read.gtin14 ?? null;
  return {
    ok: true,
    ...raw,
    code: read.code,
    gtin14,
    key: gtin14 ? "gtin:" + gtin14 : "label:" + read.code,
    shopNumber: !gtin14 || read.restricted || isShopNumber(gtin14),
    compareDigits: !!read.doubtful,
    // A damaged or cut-off product number printed as a plain label.
    suspectLabel: !gtin14 && /^(?:\d{8}|\d{11,14})$/.test(read.code),
  };
}
function whyInvalid({ rawBarcode, format }) {
  const g = normaliseGtin(rawBarcode, symbologyOf(format));
  if (g.ok) return "MALFORMED";
  if (g.problem === "bad_check_digit") return "CHECK_DIGIT_WRONG";
  return g.problem === "bad_length" ? "WRONG_LENGTH" : "MALFORMED";
}

/** The different codes in one attempt. Half of a long code is not a second one. */
export function distinctCodes(raws) {
  const by = new Map();
  for (const raw of raws) {
    const id = identify(raw);
    if (id.ok && (!by.has(id.key) || !id.compareDigits)) by.set(id.key, id);
  }
  const all = [...by.values()];
  return all.some((i) => !i.compareDigits)
    ? all.filter((i) => !i.compareDigits)
    : all;
}

/** Do the digits a person typed from the packet agree with what was read? */
export function typedMatches(typed, identity) {
  const text = String(typed ?? "").trim();
  if (!identity.gtin14) return text === identity.code;
  const digits = text.replace(/[\s-]/g, "");
  const forms = [digits, identity.compareDigits ? expandUpcE(digits) : null];
  return forms.some((d) => {
    const g = d && normaliseGtin(d);
    return !!g && g.ok && g.gtin14 === identity.gtin14;
  });
}

/** Is this a key identify() could have made? Used on events from elsewhere. */
export function validKey(key) {
  if (typeof key !== "string") return false;
  if (key.startsWith("gtin:")) {
    const g = normaliseGtin(key.slice(5));
    return /^gtin:\d{14}$/.test(key) && g.ok;
  }
  return /^label:[0-9A-Za-z][0-9A-Za-z._/+$%-]{3,47}$/.test(key);
}
