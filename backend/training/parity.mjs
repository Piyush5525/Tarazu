// Browser code against the training code, on inputs neither has been fitted on.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { demand, estimate, features, groupOf } from "../forecast/model.js";
const dir = process.argv[2], read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8")), model = read("model-final.json"), cases = read("parity-cases.json");
const worst = {}, bad = [];
let compared = 0;
for (const [i, c] of cases.entries()) {
  const f = features(c, c.date, c.h);
  const see = (what, got, want) => {
    compared++;
    const e = Math.abs(got - want) / Math.max(1, Math.abs(want));
    worst[what] = Math.max(worst[what] ?? 0, e);
    if (!(e <= 1e-9)) bad.push([i, what, got, want]);
  };
  if (!!f?.x !== !!c.x) bad.push([i, "features missing"]);
  else c.x?.forEach((w, j) => see("feature " + model.features[j], f.x[j], w));
  for (const [n, w] of Object.entries(c.want)) if (n !== "used") see(n, estimate(model, n, c, c.date, c.h, f), w);
  if (groupOf(c) !== c.group) bad.push([i, "group", groupOf(c), c.group]);
  const d = demand(model, c, c.date, c.h);
  // 30 days ahead for a new product is refused on purpose, see model.js
  if (c.h === 30 && c.group === "new") { if (d.ok) bad.push([i, "should refuse"]); }
  else if (!d.ok) bad.push([i, "no answer"]);
  else see("used", d.units, c.want.used);
}
const out = { cases: cases.length, compared, mismatches: bad.length, tolerance: 1e-9, worst, first: bad.slice(0, 5) };
writeFileSync(join(dir, "parity.json"), JSON.stringify(out, null, 1));
console.log(`Browser parity: ${cases.length} held-out inputs, ${compared} numbers compared, ${bad.length} mismatches`, bad.slice(0, 5));
process.exitCode = bad.length ? 1 : 0;
