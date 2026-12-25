// The public product list: exact lookups that can only SUGGEST a name. It holds
// no price, stock or date. A damaged file is refused whole.
import { normaliseGtin } from "../../.reference/shared/core/shop/gtin.ts";

const FIELDS =
  "gtin14 name brand category subcategory pack_amount_hint pack_unit_hint total_amount_hint total_unit_hint".split(
    " ",
  );
const UNITS = new Set(["g", "kg", "ml", "l"]);
const tidy = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();

export class CatalogueError extends Error {}

export class Catalogue {
  #rows;
  constructor(meta, rows) {
    this.meta = meta;
    this.#rows = rows;
  }
  get size() {
    return this.#rows.length;
  }
  static parse(json) {
    let data;
    try {
      data = JSON.parse(json);
    } catch {
      throw new CatalogueError("not JSON");
    }
    const { meta, rows } = data ?? {};
    if (meta?.schema !== "tarazu.public_catalogue/1")
      throw new CatalogueError("schema");
    if (!meta.attribution || !meta.licence || !meta.source)
      throw new CatalogueError("attribution missing");
    if (
      !Array.isArray(meta.fields) ||
      FIELDS.some((f, i) => meta.fields[i] !== f)
    )
      throw new CatalogueError("field layout");
    if (!Array.isArray(rows) || !rows.length)
      throw new CatalogueError("no rows");
    let previous = "";
    for (const r of rows) {
      // Sorted and unique, so an exact lookup can jump straight to the row.
      if (
        !Array.isArray(r) ||
        r.length !== FIELDS.length ||
        r.some((v) => typeof v !== "string") ||
        !/^\d{14}$/.test(r[0]) ||
        !normaliseGtin(r[0]).ok ||
        r[0] <= previous ||
        !r[1].trim()
      )
        throw new CatalogueError("bad row");
      previous = r[0];
    }
    return new Catalogue(meta, rows);
  }
  /** The row for exactly this number, or null. There is no "nearest". */
  get(gtin14) {
    const rows = this.#rows;
    let lo = 0,
      hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (rows[mid][0] < gtin14) lo = mid + 1;
      else hi = mid;
    }
    const r = rows[lo];
    if (r?.[0] !== gtin14) return null;
    const amount = Number(r[5]),
      sized = UNITS.has(r[6]) && amount > 0 && amount < 100_000;
    return {
      gtin14,
      productName: tidy(r[1]),
      brand: tidy(r[2].split(",")[0]) || null,
      category: r[3] && r[3] !== "unknown" ? r[3] : null,
      variant: null, // the list has no such field, and it is not guessed
      packSize: sized ? amount : null,
      unit: sized ? r[6] : null,
    };
  }
}

/** Loads on its own, never holding up the camera. `state` says how far it got. */
export class CatalogueLoader {
  state = "loading";
  catalogue = null;
  constructor(fetchText) {
    this.ready = Promise.resolve()
      .then(fetchText)
      .then((json) => {
        this.state = "damaged"; // unless it parses
        this.catalogue = Catalogue.parse(json);
        this.state = "ready";
      })
      .catch(() => {
        if (this.state === "loading") this.state = "missing";
      });
  }
  get(gtin14) {
    return this.catalogue?.get(gtin14) ?? null;
  }
}
