// What would have happened to the shelves? The phone's own forecast and reorder
// code decides; the invented shops' hidden demand answers. Held-out shops only.
// Assumptions: every order arrives complete after the usual lead time; reviewed
// every 7 days; a lost sale is not made up for later; oldest packets sell first.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addDays } from "../shop/time.js";
import { demand } from "../forecast/model.js";
import { reorder } from "../forecast/reorder.js";
const dir = process.argv[2], read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8")), model = read("model-final.json"), { from_day, day0, items } = read("simulation-input.json");
const every = (name) => ({ ...model, use: Object.fromEntries([7, 15, 30].map((h) => [h, Object.fromEntries(["fast", "regular", "sparse", "new", "incomplete"].map((g) => [g, name]))])) });
const policies = { used: model, simple: { ...model, use: Object.fromEntries([7, 15, 30].map((h) => [h, every(model.bestSimple[h]).use[h]])) }, ma7: every("ma7"), ma28: every("ma28") }, out = {};
for (const [name, m] of Object.entries(policies)) {
  const t = { itemDays: 0, stockoutDays: 0, wanted: 0, lost: 0, expired: 0, stockSum: 0, received: 0, refused: 0 };
  for (const it of items) {
    if (it.first > from_day - 21) continue;
    const units = it.units.slice(it.first, from_day), state = it.state.slice(it.first, from_day), promo = it.promo.slice(it.first, from_day);
    const recent = units.slice(-28).reduce((a, b) => a + b, 0) / 28;
    let shelf = [{ qty: Math.ceil(recent * 7) + 1, last: from_day + it.life }], coming = [];
    for (let d = from_day; d < it.demand.length; d++) {
      for (const c of coming.filter((c) => c.day === d)) { shelf.push({ qty: c.qty, last: d + it.life }); t.received += c.qty; }
      coming = coming.filter((c) => c.day > d);
      for (const b of shelf) if (b.last < d) { t.expired += b.qty; b.qty = 0; }
      shelf = shelf.filter((b) => b.qty > 0).sort((a, b) => a.last - b.last);
      const usable = shelf.reduce((s, b) => s + b.qty, 0), date = addDays(day0, d);
      if ((d - from_day) % 7 === 0) {
        const r = reorder({ today: date, estimate: (h) => demand(m, { units, state, promo }, date, h), stock: { usable, incoming: coming.reduce((s, c) => s + c.qty, 0), batches: shelf.map((b) => ({ qty: b.qty, lastDay: addDays(day0, b.last) })) }, rules: { leadDays: it.lead } });
        if (!r.ok) t.refused++;
        else if (r.order) coming.push({ day: d + it.lead, qty: r.order });
      }
      const want = it.demand[d], sold = Math.min(want, usable);
      let left = sold;
      for (const b of shelf) { const x = Math.min(b.qty, left); b.qty -= x; left -= x; }
      t.itemDays++; t.wanted += want; t.lost += want - sold; t.stockSum += usable - sold;
      if (want > sold) t.stockoutDays++;
      units.push(sold); state.push(usable - sold === 0 ? 2 : 1); promo.push(it.promo[d]);
    }
  }
  out[name] = { itemDays: t.itemDays, daysCustomersWentWithout: +(100 * t.stockoutDays / t.itemDays).toFixed(2), lostUnitsPercent: +(100 * t.lost / t.wanted).toFixed(2), averageDaysOfStock: +(t.stockSum / t.wanted).toFixed(2), expiredPercentOfReceived: +(100 * t.expired / t.received).toFixed(2), expiredUnits: t.expired, refusedReviews: t.refused };
}
writeFileSync(join(dir, "simulation.json"), JSON.stringify(out, null, 1));
console.table(out);
