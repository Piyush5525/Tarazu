// Counts for docs/V2_CATALOGUE_AUDIT.md, and the isolated experiment on
// barcode-company warnings. Nothing here is part of the scanner.
import { readFileSync } from "node:fs";
import { Catalogue, identify, compareWithCatalogue, itemOf } from "../.lab/v2.mjs";
const text = readFileSync(".lab/catalogue.json", "utf8"), { rows } = JSON.parse(text), cat = Catalogue.parse(text);
const n = (f) => rows.filter(f).length, all = rows.map((r) => cat.get(r[0]));
const sizeIn = (s) => { const m = /(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|ml|l|ltr)\b/i.exec(s); if (!m) return null; const u = m[2].toLowerCase(); return u === "kg" || u[0] === "l" ? m[1] * 1000 : +m[1]; };
const base = (p) => p.packSize * (p.unit === "kg" || p.unit === "l" ? 1000 : 1);
const sized = all.filter((p) => p.packSize && sizeIn(p.productName));
const groups = Map.groupBy(all, (p) => p.productName.toLowerCase() + "|" + (p.brand ?? "").toLowerCase());
console.log({
  products: rows.length, uniqueGTIN: new Set(rows.map((r) => r[0])).size, bytes: Buffer.byteLength(text),
  starts890: n((r) => r[0].startsWith("0890")), noName: n((r) => !r[1].trim()), noBrand: all.filter((p) => !p.brand).length,
  noUsablePackSize: all.filter((p) => !p.packSize).length, noCategory: all.filter((p) => !p.category).length,
  shopNumbersNeverSuggested: n((r) => identify({ text: r[0], format: "" }).shopNumber),
  nameAndPackSizeBothGiven: sized.length, nameAndPackSizeDisagree: sized.filter((p) => Math.abs(sizeIn(p.productName) - base(p)) > 1e-6).length,
  sameNameAndBrandOnSeveralCodes: [...groups.values()].filter((g) => g.length > 1).reduce((a, g) => a + g.length, 0),
  oneWordNames: all.filter((p) => !/\s/.test(p.productName)).length,
});

// Experiment: do words used by other products with the same first digits show
// that a chosen item is wrong? Learned on 70%, judged on products never seen.
let seed = 20261225;
const rnd = (k) => (seed = (seed * 48271) % 2147483647) % k;
const public_ = all.filter((p) => !identify({ text: p.gtin14, format: "" }).shopNumber && !p.gtin14.startsWith("000000"));
const learn = [], test = [];
for (const p of public_) (rnd(10) < 7 ? learn : test).push(p);
const words = (p) => [...new Set(`${p.productName} ${p.brand ?? ""}`.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2 && !/^\d/.test(w)))];
for (const length of [8, 9, 10]) {
  const known = Map.groupBy(learn, (p) => p.gtin14.slice(0, length));
  const vocabulary = new Map([...known].filter(([, g]) => g.length >= 5).map(([k, g]) => [k, new Set(g.flatMap(words))]));
  const warns = (code, item) => { const v = vocabulary.get(code.slice(0, length)), w = words(item); return v && w.length ? !w.some((x) => v.has(x)) : null; };
  const r = { firstDigits: length - 1, products: 0, brands: new Set(), noEvidence: 0, correctButWarned: 0, wrongCaught: 0, sameCompanyWrong: 0, sameCompanyCaught: 0 };
  const near = Map.groupBy(test, (p) => p.gtin14.slice(0, length));
  for (const p of test) {
    const own = warns(p.gtin14, p);
    if (own === null) { r.noEvidence++; continue; }
    r.products++;
    if (p.brand) r.brands.add(p.brand.toLowerCase());
    if (own) r.correctButWarned++;
    let other; do other = test[rnd(test.length)]; while (other === p);
    if (warns(p.gtin14, other)) r.wrongCaught++;
    const g = near.get(p.gtin14.slice(0, length)).filter((x) => x !== p);
    if (g.length) { r.sameCompanyWrong++; if (warns(p.gtin14, g[rnd(g.length)])) r.sameCompanyCaught++; }
  }
  const pct = (a, b) => (100 * a / b).toFixed(1) + "%";
  console.log({ ...r, brands: r.brands.size, unseenProducts: test.length, correctButWarnedPct: pct(r.correctButWarned, r.products), wrongCaughtPct: pct(r.wrongCaught, r.products), sameCompanyCaughtPct: pct(r.sameCompanyCaught, r.sameCompanyWrong) });
}
// For comparison: the check V2 really uses, when the exact code is listed.
let caught = 0;
for (const p of test) { let o; do o = test[rnd(test.length)]; while (o === p);
  if (compareWithCatalogue(itemOf({ name: o.productName, brand: o.brand, packSize: o.packSize, packUnit: o.unit }), p, "ready").some((w) => w.startsWith("CATALOGUE_"))) caught++; }
console.log({ exactEntryCheck: { products: test.length, wrongCaughtPct: (100 * caught / test.length).toFixed(1) + "%" } });
