import { ScanSession, MemoryStore, CatalogueLoader, validateCandidate } from "../.lab/v2.mjs";
import assert from "node:assert/strict";
// Digits printed on the two packets of the incident, as reported by the owner.
export const TEDHE = { text: "8909081007224", format: "EAN13" };
export const RED_BULL = { text: "90162602", format: "EAN8" };
export const OTHER = { text: "4006381333931", format: "EAN13" };
export const ROWS = [
  ["00000090162602", "Red Bull Energy Drink", "Red Bull", "Beverages", "", "250", "ml", "250", "ml"],
  ["04006381333931", "Plain biscuits", "", "unknown", "", "", "", "0", ""],
];
export const META = {
  schema: "tarazu.public_catalogue/1", source: "fictional", licence: "none", attribution: "Fictional test rows",
  fields: "gtin14 name brand category subcategory pack_amount_hint pack_unit_hint total_amount_hint total_unit_hint".split(" "),
};
export async function list(rows = ROWS, meta = META) {
  const l = new CatalogueLoader(async () => JSON.stringify({ meta, rows }));
  await l.ready;
  return l;
}
/** A fictional shop. Every candidate it gives is checked against the contract. */
export async function shop({ shopId = "shop-1", store = new MemoryStore(), catalogue, mayCorrect = true, ...more } = {}) {
  let n = 0;
  const withdrawn = [];
  const session = new ScanSession({
    shopId, store, catalogue: catalogue ?? (await list()), person: "tester", deviceId: shopId + "-phone", mayCorrect,
    newId: () => shopId + "-" + (more.tag ?? "") + ++n, now: () => "2026-12-25T00:00:00Z",
    onWithdraw: (id) => withdrawn.push(id),
  });
  for (const p of [
    { productId: "tedhe", name: "Tedhe Medhe", brand: "Bingo" },
    { productId: "red-bull", name: "Red Bull", brand: "Red Bull", packSize: 250, packUnit: "ml" },
    { productId: "red-label", name: "Red Label Tea", brand: "Brooke Bond", packSize: 250, packUnit: "g" },
  ]) await store.putProduct({ shopId, active: true, ...p });
  const scan = async (raw, seen = [raw]) => {
    const r = await session.identify(session.begin(), { accepted: raw, seen });
    if (r.ok) assert.deepEqual(validateCandidate(r.candidate), []);
    return r.candidate ?? r;
  };
  const link = async (c, productId, variantId = null, typedDigits = "") => {
    const p = await session.proposeLink(c, { productId, variantId });
    if (!p.ok) return p;
    return session.confirmLink(p.proposal.proposalId, { checked: p.proposal.checks, typedDigits });
  };
  return { session, store, scan, link, withdrawn };
}
